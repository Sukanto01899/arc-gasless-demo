// ─────────────────────────────────────────────────────────────────────────────
// ARC FEE RULES — the one Arc-specific gotcha that bites everybody.
// Docs: https://docs.arc.io/arc/references/evm-differences.md
// ─────────────────────────────────────────────────────────────────────────────
import { parseGwei } from 'viem'
import { MIN_MAX_FEE_PER_GAS } from '../config/arc'
import { publicClient } from './clients'

export type Fees = { maxFeePerGas: bigint; maxPriorityFeePerGas: bigint }

/**
 * WHY this function exists: Arc's minimum base fee is 20 Gwei, and a transaction
 * priced below it is SILENTLY DROPPED by the mempool. You get no receipt and no
 * error — it just never lands and your demo looks frozen. So we always clamp
 * maxFeePerGas up to at least 20 Gwei.
 */
export async function arcFees(): Promise<Fees> {
  const suggested = await publicClient.estimateFeesPerGas()
  const maxPriorityFeePerGas = suggested.maxPriorityFeePerGas ?? parseGwei('1')
  let maxFeePerGas = suggested.maxFeePerGas ?? MIN_MAX_FEE_PER_GAS

  if (maxFeePerGas < MIN_MAX_FEE_PER_GAS) maxFeePerGas = MIN_MAX_FEE_PER_GAS
  // maxFeePerGas must always cover the priority tip.
  if (maxFeePerGas < maxPriorityFeePerGas) maxFeePerGas = maxPriorityFeePerGas

  return { maxFeePerGas, maxPriorityFeePerGas }
}
