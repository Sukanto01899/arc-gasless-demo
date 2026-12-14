// ─────────────────────────────────────────────────────────────────────────────
// SERVER-SIDE KEYS. This file is the reason the backend exists at all.
//
// 🔑 TEACHING POINT: the relayer and the bundler SPEND THEIR OWN USDC on behalf
//    of users. If their keys were in the frontend, every visitor could drain
//    them. Note the variable names have no VITE_ prefix — Vite refuses to
//    expose those to the browser bundle, so the separation is enforced by the
//    tooling, not by us remembering. The same rule applies in production:
//    relayer keys belong in a KMS/HSM, not in .env either.
// ─────────────────────────────────────────────────────────────────────────────
import 'dotenv/config'
import { createPublicClient, createWalletClient, http, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { arcTestnet } from '../src/config/arc'

function requireKey(name: string): Hex {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name} in .env — run: npm run wallets:new`)
  return value as Hex
}

export const publicClient = createPublicClient({ chain: arcTestnet, transport: http() })

/** Pays gas for EIP-3009 transfers (flow 2). */
export const relayerAccount = privateKeyToAccount(requireKey('RELAYER_PRIVATE_KEY'))
export const relayerWallet = createWalletClient({ account: relayerAccount, chain: arcTestnet, transport: http() })

/**
 * Fronts the transaction fee for UserOperations (flows 3 & 4) and is reimbursed
 * by the EntryPoint. Reusing the relayer key keeps the demo to three wallets to
 * fund; in production these are different services with different risk.
 */
export const bundlerAccount = relayerAccount
export const bundlerWallet = relayerWallet
