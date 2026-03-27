# CryptoCo Frontend

Next.js 16 app demoing Newton Protocol KYC enforcement for crypto casino deposits on Sepolia.

## Prerequisites

- Node.js 18+
- A WalletConnect-compatible mobile wallet (e.g. MetaMask mobile) with Sepolia ETH

## Setup

```bash
cd frontend
npm install
```

Create a `.env.local` file in the `frontend/` directory:

```env
# Newton Protocol API key (used client-side in the browser)
NEXT_PUBLIC_NEWTON_API_KEY=your_newton_api_key

# Sepolia RPC URL (Alchemy recommended) — used server-side for tx receipt polling
SEPOLIA_ALCHEMY_URL=https://eth-sepolia.g.alchemy.com/v2/your_key

# WalletConnect project ID (get one at https://cloud.walletconnect.com)
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=your_walletconnect_project_id

# Deployed CasinoDeposit contract address on Sepolia
NEXT_PUBLIC_CASINO_DEPOSIT_ADDRESS=0x...
```

## Running

```bash
npm run dev
```

App runs at [http://localhost:3000](http://localhost:3000).

## App Flow

1. **Login** (`/`) — enter any username, stored in `sessionStorage`
2. **Casino selection** (`/casino`) — pick a casino
3. **Deposit** (`/deposit`) — 3-step flow:
   - Connect wallet via WalletConnect QR code (must be on Sepolia)
   - KYC check — browser calls Newton `evaluateIntentDirect` directly using the connected wallet
   - Execute deposit — sends ETH to `CasinoDeposit` contract with Newton attestation attached

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_NEWTON_API_KEY` | Yes | Newton Protocol API key for policy evaluation (used client-side) |
| `SEPOLIA_ALCHEMY_URL` | Yes | Sepolia RPC URL — used server-side for tx receipt polling |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | Yes | WalletConnect Cloud project ID for QR wallet connection |
| `NEXT_PUBLIC_CASINO_DEPOSIT_ADDRESS` | Yes | Deployed `CasinoDeposit` contract address on Sepolia |
