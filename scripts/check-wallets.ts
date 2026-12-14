// Pre-flight check. Run this before the talk: npm run wallets:check
import 'dotenv/config'
import { createPublicClient, formatUnits, http, type Address } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { arcTestnet, ENTRY_POINT_V07, USDC_ADDRESS } from '../src/config/arc'
import { entryPointAbi, usdcAbi } from '../src/config/abis'

const client = createPublicClient({ chain: arcTestnet, transport: http() })
const addressOf = (key?: string) => (key ? privateKeyToAccount(key as `0x${string}`).address : undefined)

const rows: [string, Address | undefined][] = [
  ['USER', addressOf(process.env.VITE_USER_PRIVATE_KEY)],
  ['RELAYER + BUNDLER', addressOf(process.env.RELAYER_PRIVATE_KEY)],
  ['PAYMASTER OWNER', addressOf(process.env.PAYMASTER_OWNER_PRIVATE_KEY)],
  ['RECEIVER', process.env.VITE_RECEIVER_ADDRESS as Address | undefined],
  ['PAYMASTER CONTRACT', process.env.VITE_PAYMASTER_ADDRESS as Address | undefined],
  ['7702 DELEGATE', process.env.VITE_DEMO_ACCOUNT_ADDRESS as Address | undefined],
]

console.log(`\nArc testnet (chain ${arcTestnet.id}) — block ${await client.getBlockNumber()}\n`)

for (const [label, address] of rows) {
  if (!address) { console.log(`${label.padEnd(20)} — not set in .env`); continue }
  const [native18, usdc6, code] = await Promise.all([
    client.getBalance({ address }),
    client.readContract({ address: USDC_ADDRESS, abi: usdcAbi, functionName: 'balanceOf', args: [address] }),
    client.getCode({ address }),
  ])
  // native18 / 10**12 == usdc6: two views of ONE balance.
  const deposit18 = await client.readContract({
    address: ENTRY_POINT_V07, abi: entryPointAbi, functionName: 'balanceOf', args: [address],
  })
  console.log(
    `${label.padEnd(20)} ${address}\n` +
    `  native18 ${formatUnits(native18, 18).padEnd(14)} usdc6 ${formatUnits(usdc6, 6).padEnd(12)}` +
    ` entryPointDeposit18 ${formatUnits(deposit18, 18)}` +
    (code && code !== '0x' ? `\n  code: ${code.length > 60 ? `${code.slice(0, 48)}… (${(code.length - 2) / 2} bytes)` : code}` : ''),
  )
}
console.log('\nFund anything empty at https://faucet.circle.com (network: Arc Testnet)\n')
