// Generates the four demo wallets and prints a ready-to-paste .env.
// Run: npm run wallets:new
//
// ⚠️  TESTNET ONLY. These keys are printed to a terminal and committed to your
//    clipboard history. Never reuse them for anything that holds real value.
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'

const make = () => {
  const privateKey = generatePrivateKey()
  return { privateKey, address: privateKeyToAccount(privateKey).address }
}

const user = make()
const relayer = make()
const paymasterOwner = make()
const receiver = make()

console.log(`
# ── paste into .env ──────────────────────────────────────────────────────────
# Browser-visible (VITE_ prefix). The user signs in the browser, so this one key
# has to be here. Everything else stays server-side.
VITE_USER_PRIVATE_KEY=${user.privateKey}
VITE_RECEIVER_ADDRESS=${receiver.address}
VITE_RELAYER_ADDRESS=${relayer.address}

# Server-only. No VITE_ prefix means Vite will NOT ship these to the browser.
RELAYER_PRIVATE_KEY=${relayer.privateKey}
PAYMASTER_OWNER_PRIVATE_KEY=${paymasterOwner.privateKey}

# Filled in after you deploy the contracts (see README step 3).
VITE_PAYMASTER_ADDRESS=
VITE_DEMO_ACCOUNT_ADDRESS=
VITE_SERVER_URL=http://localhost:8787

# ── fund these three at https://faucet.circle.com (network: Arc Testnet) ─────
# USER            ${user.address}
# RELAYER         ${relayer.address}
# PAYMASTER OWNER ${paymasterOwner.address}
# (the receiver needs nothing: ${receiver.address})
`)
