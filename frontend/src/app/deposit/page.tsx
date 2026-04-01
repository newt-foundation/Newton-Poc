"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { encodeFunctionData, parseEther, parseUnits, type Address } from "viem";
import { newtonWalletClientActions } from "@magicnewton/newton-protocol-sdk";
import { CASINO_DEPOSIT_ADDRESS } from "@/const/config";
import { CASINO_DEPOSIT_ABI } from "@/lib/contracts";
import { QRCodeSVG } from "qrcode.react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/lib/auth-context";
import { AuthGuard } from "@/lib/auth-guard";

type Step = "connect" | "evaluate" | "deposit" | "success";
type KycStatus = "idle" | "checking" | "approved" | "rejected";
type TxStatus = "idle" | "confirming" | "confirmed" | "failed";
type Currency = "usdc" | "eth";

const CASINO_NAME = "Royal Flush Casino";

const USDC_ADDRESS = (process.env.NEXT_PUBLIC_USDC_ADDRESS ?? "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238") as Address;

function DepositFlow() {
  const router = useRouter();
  const { user } = useAuth();
  const [step, setStep] = useState<Step>("connect");
  const [currency, setCurrency] = useState<Currency>("usdc");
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
  const [depositing, setDepositing] = useState(false);
  const [chipsBalance, setChipsBalance] = useState<number | null>(null);
  const [wcUri, setWcUri] = useState<string | null>(null);

  // USDC is 1:1 with chips ($1 each), ETH uses live price
  const usdcAmount = chips > 0 ? chips.toFixed(2) : null;
  const ethAmount = ethPrice && chips > 0 ? (chips / ethPrice).toFixed(6) : null;
  const amount = currency === "usdc" ? usdcAmount : ethAmount;

  const taskId = attestation
    ? (attestation.task as Record<string, unknown>)?.taskId as string | undefined
    : null;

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
      const amountHex = currency === "usdc"
        ? ("0x" + parseUnits(amount as string, 6).toString(16)) as `0x${string}`
        : ("0x" + parseEther(amount as string).toString(16)) as `0x${string}`;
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
  }, [address, amount, currency, newtonClient]);

  async function handleDeposit() {
    if (!walletClient || !address || !amount) return;
    if (currency === "eth" && !attestation) return;
    if (depositing) return;
    setDepositing(true);
    setDepositError(null);

    try {
      try {
        await walletClient.switchChain({ id: 11155111 });
      } catch {
        // Already on correct chain or wallet doesn't support switchChain
      }

      let hash: string;

      if (currency === "usdc") {
        if (!attestation) return;
        const usdcAmountUnits = parseUnits(amount, 6);

        const normalizeIntent = (intent: Record<string, unknown>) => ({
          ...intent,
          value: BigInt((intent.value as string | number | bigint) ?? 0),
          chainId: BigInt((intent.chainId as string | number | bigint) ?? 0),
        });

        const normalizeTask = (t: Record<string, unknown>) => ({
          ...t,
          taskCreatedBlock: Number(t.taskCreatedBlock ?? 0),
          quorumThresholdPercentage: Number(t.quorumThresholdPercentage ?? 0),
          initializationTimestamp: BigInt((t.initializationTimestamp as string | number | bigint) ?? 0),
          intent: normalizeIntent(t.intent as Record<string, unknown>),
        });

        const normalizePolicyData = (pd: Record<string, unknown>) => ({
          ...pd,
          expireBlock: Number(pd.expireBlock ?? 0),
        });

        const normalizePolicyTaskData = (ptd: Record<string, unknown>) => ({
          ...ptd,
          policyData: ((ptd.policyData as Record<string, unknown>[]) ?? []).map(normalizePolicyData),
        });

        const normalizePolicyConfig = (pc: Record<string, unknown>) => ({
          ...pc,
          expireAfter: Number(pc.expireAfter ?? 0),
        });

        const normalizeTaskResponse = (tr: Record<string, unknown>, taskInitTs?: bigint) => {
          const trTs = BigInt((tr.initializationTimestamp as string | number | bigint) ?? 0);
          return {
            ...tr,
            initializationTimestamp: trTs !== 0n ? trTs : (taskInitTs ?? 0n),
            intent: normalizeIntent(tr.intent as Record<string, unknown>),
            policyTaskData: normalizePolicyTaskData(tr.policyTaskData as Record<string, unknown>),
            policyConfig: normalizePolicyConfig(tr.policyConfig as Record<string, unknown>),
          };
        };

        const normalizedTask = normalizeTask(attestation.task as Record<string, unknown>);
        const normalizedTaskResponse = normalizeTaskResponse(
          attestation.taskResponse as Record<string, unknown>,
          normalizedTask.initializationTimestamp,
        );

        console.log("depositUSDC task:", JSON.stringify(normalizedTask, (_, v) => typeof v === "bigint" ? v.toString() : v, 2));
        console.log("depositUSDC taskResponse:", JSON.stringify(normalizedTaskResponse, (_, v) => typeof v === "bigint" ? v.toString() : v, 2));

        // Step 1: approve the contract to pull USDC
        const approveCalldata = encodeFunctionData({
          abi: [
            {
              name: "approve",
              type: "function",
              stateMutability: "nonpayable",
              inputs: [
                { name: "spender", type: "address" },
                { name: "amount", type: "uint256" },
              ],
              outputs: [{ name: "", type: "bool" }],
            },
          ] as const,
          functionName: "approve",
          args: [CASINO_DEPOSIT_ADDRESS, usdcAmountUnits],
        });

        const approveHash = await walletClient.sendTransaction({
          account: address,
          to: USDC_ADDRESS,
          data: approveCalldata,
          value: 0n,
        });

        let approvalReceipt = null;
        for (let attempt = 0; attempt < 30; attempt++) {
          try {
            const r = await fetch(`/api/receipt?hash=${approveHash}`);
            const data = await r.json();
            if (data.receipt) { approvalReceipt = data.receipt; break; }
          } catch { /* keep polling */ }
          await new Promise((r) => setTimeout(r, 4000));
        }
        if (!approvalReceipt) throw new Error("USDC approval not confirmed — please try again.");

        // Step 2: call depositUSDC on the contract
        const depositCalldata = encodeFunctionData({
          abi: CASINO_DEPOSIT_ABI,
          functionName: "depositUSDC",
          args: [
            usdcAmountUnits,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            normalizedTask as any,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            normalizedTaskResponse as any,
            attestation.blsSignature,
          ],
        });

        hash = await walletClient.sendTransaction({
          account: address,
          to: CASINO_DEPOSIT_ADDRESS,
          data: depositCalldata,
          value: 0n,
          gas: 500000n,
        });
      } else {
        const amountWei = parseEther(amount as string);

        const normalizeIntent = (intent: Record<string, unknown>) => ({
          ...intent,
          value: BigInt((intent.value as string | number | bigint) ?? 0),
          chainId: BigInt((intent.chainId as string | number | bigint) ?? 0),
        });

        const normalizeTask = (t: Record<string, unknown>) => ({
          ...t,
          taskCreatedBlock: Number(t.taskCreatedBlock ?? 0),
          quorumThresholdPercentage: Number(t.quorumThresholdPercentage ?? 0),
          initializationTimestamp: BigInt((t.initializationTimestamp as string | number | bigint) ?? 0),
          intent: normalizeIntent(t.intent as Record<string, unknown>),
        });

        const normalizePolicyData = (pd: Record<string, unknown>) => ({
          ...pd,
          expireBlock: Number(pd.expireBlock ?? 0),
        });

        const normalizePolicyTaskData = (ptd: Record<string, unknown>) => ({
          ...ptd,
          policyData: ((ptd.policyData as Record<string, unknown>[]) ?? []).map(normalizePolicyData),
        });

        const normalizePolicyConfig = (pc: Record<string, unknown>) => ({
          ...pc,
          expireAfter: Number(pc.expireAfter ?? 0),
        });

        const normalizeTaskResponse = (tr: Record<string, unknown>, taskInitTs?: bigint) => {
          const trTs = BigInt((tr.initializationTimestamp as string | number | bigint) ?? 0);
          return {
            ...tr,
            initializationTimestamp: trTs !== 0n ? trTs : (taskInitTs ?? 0n),
            intent: normalizeIntent(tr.intent as Record<string, unknown>),
            policyTaskData: normalizePolicyTaskData(tr.policyTaskData as Record<string, unknown>),
            policyConfig: normalizePolicyConfig(tr.policyConfig as Record<string, unknown>),
          };
        };

        const normalizedTask = normalizeTask(attestation!.task as Record<string, unknown>);
        const normalizedTaskResponse = normalizeTaskResponse(
          attestation!.taskResponse as Record<string, unknown>,
          normalizedTask.initializationTimestamp,
        );

        const calldata = encodeFunctionData({
          abi: CASINO_DEPOSIT_ABI,
          functionName: "deposit",
          args: [
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            normalizedTask as any,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            normalizedTaskResponse as any,
            attestation!.blsSignature,
          ],
        });

        hash = await walletClient.sendTransaction({
          account: address,
          to: CASINO_DEPOSIT_ADDRESS,
          data: calldata,
          value: amountWei,
          gas: 500000n,
        });
      }

      setTxHash(hash);
      setTxStatus("confirming");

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
        if (user) {
          const playerRef = doc(db, "players", user.uid);
          const snap = await getDoc(playerRef);
          const current = snap.exists() ? (snap.data().chips ?? 0) : 0;
          await setDoc(playerRef, { chips: current + chips, email: user.email }, { merge: true });
        }
        setChipsBalance(chips);
        setTxStatus("confirmed");
        setStep("success");
      } else {
        setTxStatus("failed");
        setDepositError("Transaction was reverted on-chain.");
      }
    } catch (err: unknown) {
      setTxStatus("idle");
      setDepositing(false);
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
          {user && (
            <div className="text-right">
              <p className="text-gray-400 text-xs">Player</p>
              <p className="text-white font-semibold text-sm">
                {user.email}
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
                  {/* Currency toggle */}
                  <div>
                    <label className="block text-sm text-gray-400 mb-1">Payment currency</label>
                    <div className="flex rounded-lg overflow-hidden border border-gray-700">
                      <button
                        onClick={() => { setCurrency("usdc"); setKycStatus("idle"); setAttestation(null); }}
                        disabled={kycStatus === "approved"}
                        className={`flex-1 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${currency === "usdc" ? "bg-indigo-600 text-white" : "bg-gray-800 text-gray-400 hover:text-white"}`}
                      >
                        USDC
                      </button>
                      <button
                        onClick={() => { setCurrency("eth"); setKycStatus("idle"); setAttestation(null); }}
                        disabled={kycStatus === "approved"}
                        className={`flex-1 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${currency === "eth" ? "bg-indigo-600 text-white" : "bg-gray-800 text-gray-400 hover:text-white"}`}
                      >
                        ETH
                      </button>
                    </div>
                  </div>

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
                      {currency === "usdc"
                        ? <>=&nbsp;<span className="text-gray-300">{usdcAmount} USDC</span> (1 chip = $1)</>
                        : ethPrice
                          ? <>=&nbsp;<span className="text-gray-300">{ethAmount} ETH</span> at ${ethPrice.toLocaleString()}/ETH</>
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
                        {currency === "usdc" ? `${usdcAmount} USDC` : `${ethAmount} ETH`}
                      </span>{" "}
                      → Casino treasury
                    </div>

                    {txStatus === "idle" && !depositing && (
                      <button
                        onClick={handleDeposit}
                        className="w-full py-3 bg-green-600 hover:bg-green-500 text-white font-bold rounded-lg transition-colors"
                      >
                        Deposit Now
                      </button>
                    )}

                    {depositing && txStatus === "idle" && (
                      <div className="flex items-center gap-3 py-3 px-4 bg-gray-800 rounded-lg">
                        <Spinner />
                        <span className="text-gray-300 text-sm">
                          Approving USDC...
                        </span>
                      </div>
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
                          onClick={() => { setTxStatus("idle"); setDepositing(false); setDepositError(null); setTxHash(null); }}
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
                        {user?.email}: {chipsBalance?.toLocaleString()} chips balance
                      </p>
                      <p className="text-gray-400 text-xs mt-1">
                        {currency === "usdc"
                          ? "Paid with USDC"
                          : "Verified by Newton Protocol + Chainalysis"}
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

export default function DepositPage() {
  return (
    <AuthGuard>
      <DepositFlow />
    </AuthGuard>
  );
}
