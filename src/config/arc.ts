// ─────────────────────────────────────────────────────────────────────────────
// ARC TESTNET CONFIG — every address and number in this demo comes from here.
// Sources (read these, don't guess):
//   https://docs.arc.io/arc/references/connect-to-arc.md
//   https://docs.arc.io/arc/references/contract-addresses.md
//   https://docs.arc.io/arc/references/evm-differences.md
//   https://docs.arc.io/integrate/relayers-and-paymasters.md
// ─────────────────────────────────────────────────────────────────────────────
import { defineChain, parseGwei, type Address } from 'viem'

export const arcTestnet = defineChain({
  id: 5042002,
  name: 'Arc Testnet',
  // WHY "USDC" and 18 decimals: on Arc the gas token IS USDC. The *native*
  // balance is 18-decimal, even though the ERC-20 interface reports 6.
  nativeCurrency: { name: 'USDC', symbol: 'USDC', decimals: 18 },
  rpcUrls: { default: { http: ['https://rpc.testnet.arc.io'] } },
  blockExplorers: { default: { name: 'Arc Explorer', url: 'https://explorer.testnet.arc.io' } },
})

/** Optional ERC-20 interface over native USDC. 6 decimals. */
export const USDC_ADDRESS = '0x3600000000000000000000000000000000000000' as Address

/** ERC-4337 EntryPoint v0.7, verified live with eth_getCode on Arc testnet. */
export const ENTRY_POINT_V07 = '0x0000000071727De22E5E9d8BAf0edAc6f37da032' as Address

/** Testnet-only address Arc keeps on the blocklist. Value transfers to it revert. */
export const BLOCKLISTED_TEST_ADDRESS = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8' as Address

// Two decimal worlds, always labelled in variable names (…6 vs …18):
export const USDC_ERC20_DECIMALS = 6   // USDC.balanceOf / transfer amounts
export const NATIVE_DECIMALS = 18      // gas, msg.value, eth_getBalance
/** native18 / SCALE_18_TO_6 = usdc6. Arc docs: divide by 10^12. */
export const SCALE_18_TO_6 = 10n ** 12n

// WHY this matters: Arc's minimum base fee is 20 Gwei and the mempool SILENTLY
// DROPS anything cheaper — no receipt, no error, the tx just never lands.
export const MIN_MAX_FEE_PER_GAS = parseGwei('20')

export const explorerTxUrl = (hash: string) =>
  `${arcTestnet.blockExplorers.default.url}/tx/${hash}`
export const explorerAddressUrl = (address: string) =>
  `${arcTestnet.blockExplorers.default.url}/address/${address}`
