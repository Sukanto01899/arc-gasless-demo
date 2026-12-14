// OPTIONAL Foundry-free top-up. Run: npm run paymaster:fund -- 5
// (Canonical version: contracts/script/FundPaymaster.s.sol)
import 'dotenv/config'
import { createPublicClient, createWalletClient, formatUnits, http, parseEther, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { arcTestnet, ENTRY_POINT_V07, MIN_MAX_FEE_PER_GAS } from '../src/config/arc'
import { entryPointAbi } from '../src/config/abis'

const paymasterAddress = process.env.VITE_PAYMASTER_ADDRESS as Address
const amount18 = parseEther(process.argv[2] ?? '2') // whole USDC in -> 18 dp out

const owner = privateKeyToAccount(process.env.PAYMASTER_OWNER_PRIVATE_KEY as Hex)
const publicClient = createPublicClient({ chain: arcTestnet, transport: http() })
const wallet = createWalletClient({ account: owner, chain: arcTestnet, transport: http() })

// Deposit straight into the EntryPoint on the paymaster's behalf: that is the
// balance EntryPoint charges, not the paymaster contract's own USDC balance.
const hash = await wallet.writeContract({
  address: ENTRY_POINT_V07, abi: entryPointAbi, functionName: 'depositTo', args: [paymasterAddress],
  value: amount18, maxFeePerGas: MIN_MAX_FEE_PER_GAS + MIN_MAX_FEE_PER_GAS / 4n, maxPriorityFeePerGas: 10n ** 9n,
})
await publicClient.waitForTransactionReceipt({ hash })

const deposit18 = await publicClient.readContract({
  address: ENTRY_POINT_V07, abi: entryPointAbi, functionName: 'balanceOf', args: [paymasterAddress],
})
console.log(`${hash}\npaymaster deposit now: ${formatUnits(deposit18, 18)} USDC`)
