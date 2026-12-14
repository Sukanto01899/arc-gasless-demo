// ─────────────────────────────────────────────────────────────────────────────
// BALANCES — and the 6-vs-18 decimal trap that makes Arc different.
//
// On Arc, USDC is BOTH the gas token and an ERC-20. One balance, two views:
//   • native18  — what eth_getBalance returns, what gas is charged in  (18 dp)
//   • usdc6     — what USDC.balanceOf returns, what transfers use      (6 dp)
// native18 / 10**12 == usdc6. Never store the 6-dp value as the truth: the
// truncation loses real money.
// ─────────────────────────────────────────────────────────────────────────────
import { formatUnits, type Address } from 'viem'
import { ENTRY_POINT_V07, USDC_ADDRESS } from '../config/arc'
import { entryPointAbi, usdcAbi } from '../config/abis'
import { publicClient } from './clients'

export type Party = { label: string; role: string; address: Address }

export type Balance = {
  native18: bigint
  usdc6: bigint
  /** EntryPoint deposit, 18 dp. Only read for the ERC-4337 flows. */
  deposit18?: bigint
}

export type Snapshot = Record<Address, Balance>

/** One read per party. Deliberately not batched — easier to follow on screen. */
export async function readSnapshot(parties: Party[], withDeposits = false): Promise<Snapshot> {
  const entries = await Promise.all(
    parties.map(async ({ address }) => {
      const [native18, usdc6, deposit18] = await Promise.all([
        publicClient.getBalance({ address }),
        publicClient.readContract({ address: USDC_ADDRESS, abi: usdcAbi, functionName: 'balanceOf', args: [address] }),
        withDeposits
          ? publicClient.readContract({ address: ENTRY_POINT_V07, abi: entryPointAbi, functionName: 'balanceOf', args: [address] })
          : Promise.resolve(undefined),
      ])
      return [address, { native18, usdc6, deposit18 }] as const
    }),
  )
  return Object.fromEntries(entries)
}

/** 1234567890123456789n -> "1.234568" */
export function formatNative18(native18: bigint): string {
  return Number(formatUnits(native18, 18)).toLocaleString('en-US', {
    minimumFractionDigits: 6,
    maximumFractionDigits: 6,
  })
}

/** Signed change, for the "what moved" column. "-0.001234" / "+1.000000" */
export function formatDelta18(before: bigint, after: bigint): string {
  const diff = after - before
  if (diff === 0n) return '0'
  const sign = diff > 0n ? '+' : '-'
  const magnitude = diff > 0n ? diff : -diff
  return sign + formatNative18(magnitude)
}
