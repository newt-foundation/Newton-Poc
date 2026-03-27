import { createWalletClient, custom, type Address } from "viem";
import { sepolia } from "viem/chains";

declare global {
  interface Window {
    ethereum?: {
      request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
      on: (event: string, handler: (...args: unknown[]) => void) => void;
      removeListener: (event: string, handler: (...args: unknown[]) => void) => void;
    };
  }
}

export async function connectMetaMask(forceAccountPicker = false): Promise<{
  address: Address;
  client: ReturnType<typeof createWalletClient>;
}> {
  if (!window.ethereum) {
    throw new Error("MetaMask not found. Please install MetaMask.");
  }

  let accounts: string[];

  if (forceAccountPicker) {
    // wallet_requestPermissions forces the account picker and returns the granted accounts
    const permissions = (await window.ethereum.request({
      method: "wallet_requestPermissions",
      params: [{ eth_accounts: {} }],
    })) as Array<{ parentCapability: string; caveats?: Array<{ type: string; value: string[] }> }>;

    const ethPerm = permissions?.find((p) => p.parentCapability === "eth_accounts");
    accounts = ethPerm?.caveats?.[0]?.value ?? [];

    // Fallback: if caveats not populated, request accounts normally
    if (accounts.length === 0) {
      accounts = (await window.ethereum.request({ method: "eth_accounts" })) as string[];
    }
  } else {
    accounts = (await window.ethereum.request({
      method: "eth_requestAccounts",
    })) as string[];
  }

  if (!accounts || accounts.length === 0) {
    throw new Error("No accounts found. Please unlock MetaMask.");
  }

  const address = accounts[0] as Address;

  // Switch to Sepolia
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0xaa36a7" }],
    });
  } catch (switchErr: unknown) {
    // Chain not added yet — add it
    if ((switchErr as { code?: number }).code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: "0xaa36a7",
          chainName: "Sepolia",
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
          rpcUrls: ["https://rpc.sepolia.org"],
          blockExplorerUrls: ["https://sepolia.etherscan.io"],
        }],
      });
    } else {
      throw switchErr;
    }
  }

  const client = createWalletClient({
    account: address,
    chain: sepolia,
    transport: custom(window.ethereum),
  });

  return { address, client };
}
