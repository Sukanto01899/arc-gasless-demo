// Thin fetch wrappers for the two backend endpoints. Nothing clever here —
// the point is that the browser NEVER holds the relayer's or bundler's key.
import type { Address, Hex } from 'viem'
import { SERVER_URL } from './clients'
import type { WireUserOp } from './userop'

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${SERVER_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await response.json()
  if (!response.ok) throw new Error(json.error ?? `${path} failed with ${response.status}`)
  return json as T
}

/** EIP-3009 authorization the user signed. The relayer submits it and pays gas. */
export type RelayRequest = {
  from: Address; to: Address; value6: string
  validAfter: string; validBefore: string; nonce: Hex
  v: number; r: Hex; s: Hex
}

export const relayEip3009 = (body: RelayRequest) =>
  post<{ txHash: Hex; gasUsed: string; gasCost18: string }>('/api/relay-3009', body)

/** A signed UserOperation plus the user's EIP-7702 authorization for the delegate. */
export type BundleRequest = {
  userOp: WireUserOp
  authorization: { address: Address; chainId: number; nonce: number; r: Hex; s: Hex; yParity: number }
}

export type BundleResult = {
  txHash: Hex
  gasUsed: string
  /** What the bundler's transaction cost, in native USDC (18 dp). */
  gasCost18: string
  /** What EntryPoint actually charged the account or paymaster (18 dp). */
  actualGasCost18: string
  /** false when the op was paid for but the inner call reverted. */
  success: boolean
  revertReason?: string
}

export const submitUserOp = (body: BundleRequest) => post<BundleResult>('/api/bundle', body)
