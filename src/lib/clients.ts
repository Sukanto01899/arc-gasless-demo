// ─────────────────────────────────────────────────────────────────────────────
// DEMO WALLETS. Loaded from .env so the live demo needs no MetaMask popups.
//
// 🔑 TEACHING POINT: only the USER's key is here. A private key in frontend
//    code is shipped to every visitor's browser — fine for a throwaway testnet
//    demo wallet, catastrophic for anything else. The RELAYER and BUNDLER keys
//    live in server/wallets.ts and are never bundled by Vite: Vite only exposes
//    variables prefixed with VITE_, which is exactly why they aren't.
// ─────────────────────────────────────────────────────────────────────────────
import { createPublicClient, createWalletClient, http, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { arcTestnet } from '../config/arc'

// Vite inlines import.meta.env at build time. Under Node (tsx) it does not
// exist, so fall back to process.env — that way 'npm run test:flows' can run
// these exact flow files headlessly, with no browser and no second copy of
// the logic to keep in sync.
const env: Record<string, string | undefined> =
  (import.meta as ImportMeta & { env?: Record<string, string> }).env ??
  globalThis.process?.env ??
  {}

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing ${name} in .env — run: npm run wallets:new`)
  return value
}

/** Reads chain state. No key, no signing. */
export const publicClient = createPublicClient({ chain: arcTestnet, transport: http() })

/** The user. The only account that signs in the browser. */
export const userAccount = privateKeyToAccount(
  required('VITE_USER_PRIVATE_KEY', env.VITE_USER_PRIVATE_KEY) as Hex,
)

export const userWallet = createWalletClient({
  account: userAccount,
  chain: arcTestnet,
  transport: http(),
})

export const RECEIVER_ADDRESS = required('VITE_RECEIVER_ADDRESS', env.VITE_RECEIVER_ADDRESS) as Address
/** Display only — the browser never holds the relayer's key. */
export const RELAYER_ADDRESS = required('VITE_RELAYER_ADDRESS', env.VITE_RELAYER_ADDRESS) as Address
export const PAYMASTER_ADDRESS = required('VITE_PAYMASTER_ADDRESS', env.VITE_PAYMASTER_ADDRESS) as Address
/** The EIP-7702 delegate contract every demo EOA points at. */
export const DEMO_ACCOUNT_ADDRESS = required('VITE_DEMO_ACCOUNT_ADDRESS', env.VITE_DEMO_ACCOUNT_ADDRESS) as Address

export const SERVER_URL = env.VITE_SERVER_URL ?? 'http://localhost:8787'
