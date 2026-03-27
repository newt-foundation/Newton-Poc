"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { encodeFunctionData, parseEther, type Address } from "viem";
import { sepolia } from "viem/chains";
import { newtonWalletClientActions } from "@magicnewton/newton-protocol-sdk";
import { CASINO_DEPOSIT_ADDRESS } from "@/const/config";
import { CASINO_DEPOSIT_ABI } from "@/lib/contracts";
import { QRCodeSVG } from "qrcode.react";

type Step = "connect" | "evaluate" | "deposit" | "success";
type KycStatus = "idle" | "checking" | "approved" | "rejected";
type TxStatus = "idle" | "confirming" | "confirmed" | "failed";

const CASINO_NAME = "Royal Flush Casino";

export default function DepositPage() {
  const router = useRouter();
  const [userId, setUserId] = useState<string>("");
  const [step, setStep] = useState<Step>("connect");
  const [address, setAddress] = useState<Address | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [walletClient, setWalletClient] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [newtonClient, setNewtonClient] = useState<any>(null);
  const [chips, setChips] = useState(10);
  const [ethPrice, setEthPrice] = useState<number | null>(null);
  const [kycStatus, setKycStatus] = useState<KycStatus>("idle");
  const [kycError, setKycError] = useState<string | null>(null);
  const [attestation, setAttestation] = useState<{
    task: unknown;
    taskResponse: unknown;
    blsSignature: `0x${string}`;
  } | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txStatus, setTxStatus] = useState<TxStatus>("idle");
  const [depositError, setDepositError] = useState<string | null>(null);
  const [chipsBalance, setChipsBalance] = useState<number | null>(null);
  const [wcUri, setWcUri] = useState<string | null>(null);
  // ETH amount derived from chips count and live price (1 chip = $1)
  const amount = ethPrice && chips > 0
    ? (chips / ethPrice).toFixed(6)
    : null;

  const taskId = attestation
    ? (attestation.task as Record<string, unknown>)?.taskId as string | undefined
    : null;

  useEffect(() => {
    const stored = sessionStorage.getItem("activeUserId");
    if (stored) setUserId(stored);
  }, []);

  useEffect(() => {
    fetch("https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd")
      .then((r) => r.json())
      .then((d) => setEthPrice(Math.round(d.ethereum.usd)))
      .catch(() => setEthPrice(3000)); // fallback if API fails
  }, []);

  useEffect(() => {
    handleQrConnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleQrConnect() {
    try {
      const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
      if (!projectId) {
        throw new Error(
          "WalletConnect Project ID not configured. Add NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID to .env.local"
        );
      }

      const { EthereumProvider } = await import(
        "@walletconnect/ethereum-provider"
      );
      const { createWalletClient, custom } = await import("viem");
      const { sepolia } = await import("viem/chains");

      const provider = await EthereumProvider.init({
        projectId,
        chains: [11155111],
        showQrModal: false,
        methods: [
          "eth_sendTransaction",
          "eth_accounts",
          "eth_requestAccounts",
        ],
        events: ["chainChanged", "accountsChanged"],
        metadata: {
          name: CASINO_NAME,
          description: "Newton-enforced sanctions screening deposit",
          url: typeof window !== "undefined" ? window.location.origin : "",
          icons: [],
        },
      });

      provider.on("display_uri", (uri: string) => {
        setWcUri(uri);
      });

      await provider.connect();
      setWcUri(null);

      let accounts = provider.accounts as string[];
      if (!accounts || accounts.length === 0) {
        accounts = (await provider.request({
          method: "eth_requestAccounts",
        })) as string[];
      }
      if (!accounts || accounts.length === 0)
        throw new Error("No accounts returned");

      const addr = accounts[0] as Address;
      const client = createWalletClient({
        account: addr,
        chain: sepolia,
        transport: custom(provider),
      });

      const newton = client.extend(
        newtonWalletClientActions({
          apiKey: process.env.NEXT_PUBLIC_NEWTON_API_KEY!,
          policyContractAddress: CASINO_DEPOSIT_ADDRESS,
        })
      );

      setAddress(addr);
      setWalletClient(client);
      setNewtonClient(newton);
      setStep("evaluate");
      setKycStatus("idle");
      setAttestation(null);
    } catch (err: unknown) {
      setWcUri(null);
      alert(err instanceof Error ? err.message : "WalletConnect failed");
    }
  }

  const handleEvaluate = useCallback(async () => {
    if (!address || !amount || !newtonClient) return;
    setKycStatus("checking");
    setKycError(null);
    setAttestation(null);

    try {
      const amountWei = parseEther(amount as string);
      const amountHex = ("0x" + amountWei.toString(16)) as `0x${string}`;
      const wasmArgs = ("0x" + Buffer.from(address).toString("hex")) as `0x${string}`;

      const { result } = await newtonClient.evaluateIntentDirect({
        policyClient: CASINO_DEPOSIT_ADDRESS,
        intent: {
          from: address,
          to: CASINO_DEPOSIT_ADDRESS,
          value: amountHex,
          data: "0x",
          chainId: 11155111,
          functionSignature: "0x",
        },
        wasmArgs,
        timeout: 60000,
      });

      if (result.evaluationResult) {
        setKycStatus("approved");
        setAttestation({
          task: result.task,
          taskResponse: result.taskResponse,
          blsSignature: result.blsSignature,
        });
        setStep("deposit");
      } else {
        setKycStatus("rejected");
      }
    } catch (err: unknown) {
      setKycStatus("idle");
      setKycError(
        err instanceof Error ? err.message : "Evaluation failed. Try again."
      );
    }
  }, [address, amount, newtonClient]);

  async function handleDeposit() {
    if (!walletClient || !address || !attestation || !amount) return;
    setDepositError(null);

    try {
      // Ensure wallet is on Sepolia before sending
      try {
        await walletClient.switchChain({ id: 11155111 });
      } catch {
        // Already on correct chain or wallet doesn't support switchChain
      }

      const amountWei = parseEther(amount as string);

      // Normalize task/taskResponse: the Newton SDK may not include
      // initializationTimestamp in taskResponse (added in the latest struct
      // version), so fall back to the value from task (same field, same value).
      const taskObj = attestation.task as Record<string, unknown>;
      const taskTs = taskObj?.initializationTimestamp != null
        ? BigInt(taskObj.initializationTimestamp as string | number)
        : 0n;

      const normalizeTimestamp = (obj: unknown, fallback: bigint): unknown => {
        if (!obj || typeof obj !== "object") return obj;
        const o = obj as Record<string, unknown>;
        return {
          ...o,
          initializationTimestamp: o.initializationTimestamp != null
            ? BigInt(o.initializationTimestamp as string | number)
            : fallback,
        };
      };

      const calldata = encodeFunctionData({
        abi: CASINO_DEPOSIT_ABI,
        functionName: "deposit",
        args: [
          normalizeTimestamp(attestation.task, 0n) as Parameters<
            typeof encodeFunctionData
          >[0]["args"] extends [infer T, ...unknown[]] ? T : never,
          normalizeTimestamp(attestation.taskResponse, taskTs) as Parameters<
            typeof encodeFunctionData
          >[0]["args"] extends [unknown, infer T, ...unknown[]] ? T : never,
          attestation.blsSignature,
        ],
      });

      const hash = await walletClient.sendTransaction({
        account: address,
        to: CASINO_DEPOSIT_ADDRESS,
        data: calldata,
        value: amountWei,
        gas: 1000000n,
      });

      setTxHash(hash);
      setTxStatus("confirming");

      // Poll via server-side API (uses reliable server Alchemy key, avoids browser RPC issues)
      let receipt = null;
      for (let attempt = 0; attempt < 60; attempt++) {
        try {
          const r = await fetch(`/api/receipt?hash=${hash}`);
          const data = await r.json();
          if (data.receipt) { receipt = data.receipt; break; }
        } catch {
          // transient error, keep polling
        }
        await new Promise((r) => setTimeout(r, 5000));
      }
      if (!receipt) throw new Error("Transaction not confirmed after 5 minutes");

      if (receipt.status === "0x1" || receipt.status === "success") {
        setChipsBalance(chips);
        setTxStatus("confirmed");
        setStep("success");
      } else {
        setTxStatus("failed");
        setDepositError("Transaction was reverted on-chain.");
      }
    } catch (err: unknown) {
      setTxStatus("idle");
      setDepositError(
        err instanceof Error ? err.message : "Transaction failed."
      );
    }
  }

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Casino header */}
      <header className="border-b border-gray-800 bg-gray-900 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-3xl">♠</span>
          <div>
            <h1 className="text-white font-bold text-lg">{CASINO_NAME}</h1>
            <p className="text-gray-400 text-xs">Newton-enforced compliance</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {userId && (
            <div className="text-right">
              <p className="text-gray-400 text-xs">Player</p>
              <p className="text-white font-mono font-semibold text-sm">
                {userId}
              </p>
            </div>
          )}
          <button
            onClick={() => router.push("/")}
            className="text-xs text-gray-400 hover:text-white transition-colors"
          >
            Log out
          </button>
        </div>
      </header>


      <div className="flex items-start justify-center py-12 px-4">
        <div className="w-full max-w-lg">
          <div className="mb-6 flex items-center gap-2">
            <button
              onClick={() => router.push("/operator")}
              className="text-gray-400 hover:text-white text-sm transition-colors"
            >
              ← Back
            </button>
          </div>

          <div className="space-y-4">
            {/* Step 1 — Connect */}
            <StepCard
              number={1}
              title="Connect Wallet"
              active={step === "connect"}
              done={step !== "connect"}
            >
              {step === "connect" ? (
                <div className="mt-4 flex flex-col items-center gap-3">
                  {wcUri ? (
                    <>
                      <div className="bg-white p-3 rounded-xl">
                        <QRCodeSVG value={wcUri} size={220} />
                      </div>
                      <p className="text-gray-400 text-xs text-center">
                        Open your wallet app and scan with its built-in QR scanner
                      </p>
                      <a
                        href={wcUri}
                        className="text-xs text-indigo-400 hover:text-indigo-300 underline"
                      >
                        Or tap here to open in wallet app
                      </a>
                    </>
                  ) : (
                    <div className="flex items-center gap-3 py-4">
                      <Spinner />
                      <span className="text-gray-400 text-sm">Generating QR code...</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-sm text-green-400 font-mono break-all">
                    {address}
                  </p>
                  <button
                    onClick={() => {
                      setStep("connect");
                      setAddress(null);
                      setWalletClient(null);
                      setKycStatus("idle");
                      setAttestation(null);
                    }}
                    className="shrink-0 text-xs text-gray-400 hover:text-white underline transition-colors"
                  >
                    Switch
                  </button>
                </div>
              )}
            </StepCard>

            {/* Step 2 — Compliance Check */}
            {step !== "connect" && (
              <StepCard
                number={2}
                title="Compliance check"
                active={step === "evaluate"}
                done={kycStatus === "approved"}
              >
                <div className="mt-4 space-y-3">
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">
                      Chips to buy
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold">$</span>
                      <input
                        type="number"
                        value={chips}
                        onChange={(e) => setChips(Math.max(1, Math.round(Number(e.target.value))))}
                        min="1"
                        step="1"
                        disabled={kycStatus === "approved"}
                        className="w-full pl-7 pr-4 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-white disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-gray-500">
                      {ethPrice
                        ? <>= <span className="text-gray-300">{amount} ETH</span> at ${ethPrice.toLocaleString()}/ETH</>
                        : "Fetching ETH price…"}
                    </p>
                  </div>

                  {kycStatus === "idle" && (
                    <button
                      onClick={handleEvaluate}
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-lg transition-colors"
                    >
                      Next
                    </button>
                  )}

                  {kycStatus === "checking" && (
                    <div className="flex items-center gap-3 py-3 px-4 bg-gray-800 rounded-lg">
                      <Spinner />
                      <span className="text-gray-300 text-sm">
                        Screening wallet...
                      </span>
                    </div>
                  )}

                  {kycStatus === "approved" && (
                    <div className="space-y-2">
                    <div className="flex items-center gap-2 py-3 px-4 bg-green-900/40 border border-green-700 rounded-lg">
                      <span className="text-green-400 text-lg">✓</span>
                      <span className="text-green-300 font-semibold">
                        Wallet screen passed
                      </span>
                    </div>
                    {taskId && (
                      <p className="text-xs text-gray-500 break-all px-1">
                        <a
                          href={`https://explorer.newton.xyz/testnet/task/${taskId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-indigo-400 hover:underline"
                        >
                          View on Newton Explorer ↗
                        </a>
                      </p>
                    )}
                    </div>
                  )}

                  {kycStatus === "rejected" && (
                    <div className="py-3 px-4 bg-red-900/40 border border-red-700 rounded-lg">
                      <div className="flex items-center gap-2">
                        <span className="text-red-400 text-lg">✗</span>
                        <span className="text-red-300 font-semibold">
                          Wallet blocked
                        </span>
                      </div>
                      <p className="mt-1 text-red-400 text-xs">
                        This wallet address appears on a sanctions list and
                        cannot proceed.
                      </p>
                    </div>
                  )}

                  {kycError && (
                    <div className="py-2 px-4 bg-red-900/20 border border-red-800 rounded-lg">
                      <p className="text-red-400 text-xs">{kycError}</p>
                      <button
                        onClick={handleEvaluate}
                        className="mt-2 text-xs text-indigo-400 hover:text-indigo-300"
                      >
                        Retry
                      </button>
                    </div>
                  )}
                </div>
              </StepCard>
            )}

            {/* Step 3 — Execute Deposit */}
            {(step === "deposit" || step === "success") && (
              <StepCard
                number={3}
                title="Execute Deposit"
                active={step === "deposit"}
                done={step === "success"}
              >
                {step === "deposit" && (
                  <div className="mt-4 space-y-3">
                    <div className="py-3 px-4 bg-gray-800 rounded-lg text-sm text-gray-300">
                      Deposit{" "}
                      <span className="text-white font-semibold">
                        {amount} ETH
                      </span>{" "}
                      → Casino treasury
                    </div>

                    {txStatus === "idle" && (
                      <button
                        onClick={handleDeposit}
                        className="w-full py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg transition-colors"
                      >
                        Deposit Now
                      </button>
                    )}

                    {txStatus === "confirming" && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-3 py-3 px-4 bg-gray-800 rounded-lg">
                          <Spinner />
                          <span className="text-gray-300 text-sm">
                            Waiting for confirmation...
                          </span>
                        </div>
                        {txHash && (
                          <p className="text-xs text-gray-500 break-all px-1">
                            <a
                              href={`https://sepolia.etherscan.io/tx/${txHash}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-indigo-400 hover:underline"
                            >
                              View on Etherscan ↗
                            </a>
                          </p>
                        )}
                      </div>
                    )}

                    {txStatus === "failed" && (
                      <div className="py-3 px-4 bg-red-900/40 border border-red-700 rounded-lg space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="text-red-400 text-lg">✗</span>
                          <span className="text-red-300 font-semibold">Transaction reverted</span>
                        </div>
                        {txHash && (
                          <a
                            href={`https://sepolia.etherscan.io/tx/${txHash}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-indigo-400 hover:underline block"
                          >
                            View on Etherscan ↗
                          </a>
                        )}
                        <button
                          onClick={() => { setTxStatus("idle"); setDepositError(null); setTxHash(null); }}
                          className="text-xs text-gray-400 hover:text-white underline"
                        >
                          Try again
                        </button>
                      </div>
                    )}

                    {depositError && txStatus !== "failed" && (
                      <p className="text-red-400 text-xs px-1">{depositError}</p>
                    )}
                  </div>
                )}

                {step === "success" && (
                  <div className="mt-4 space-y-3">
                    <div className="py-4 px-4 bg-green-900/30 border border-green-700 rounded-lg text-center">
                      <div className="text-3xl mb-2">🎰</div>
                      <p className="text-green-300 font-bold text-lg">
                        +{chipsBalance?.toLocaleString()} chips added!
                      </p>
                      <p className="text-yellow-400 font-semibold mt-1">
                        {userId}: {chipsBalance?.toLocaleString()} chips balance
                      </p>
                      <p className="text-gray-400 text-xs mt-1">
                        Verified by Newton Protocol + Chainalysis
                      </p>
                    </div>
                    {txHash && (
                      <p className="text-xs text-gray-500 break-all px-1">
                        Tx:{" "}
                        <a
                          href={`https://sepolia.etherscan.io/tx/${txHash}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-indigo-400 hover:underline"
                        >
                          {txHash}
                        </a>
                      </p>
                    )}
                    <button
                      onClick={() => router.push("/operator")}
                      className="w-full py-2.5 bg-gray-800 hover:bg-gray-700 text-white rounded-lg transition-colors text-sm"
                    >
                      Back to Dashboard
                    </button>
                  </div>
                )}
              </StepCard>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StepCard({
  number,
  title,
  active,
  done,
  children,
}: {
  number: number;
  title: string;
  active: boolean;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-2xl border p-6 transition-colors ${
        active
          ? "bg-gray-900 border-indigo-600"
          : done
          ? "bg-gray-900 border-green-800"
          : "bg-gray-900/50 border-gray-800 opacity-50"
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold ${
            done
              ? "bg-green-600 text-white"
              : active
              ? "bg-indigo-600 text-white"
              : "bg-gray-700 text-gray-400"
          }`}
        >
          {done ? "✓" : number}
        </div>
        <h2 className="text-white font-semibold">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Spinner() {
  return (
    <div className="w-5 h-5 border-2 border-gray-600 border-t-indigo-400 rounded-full animate-spin" />
  );
}
