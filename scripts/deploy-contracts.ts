// ─────────────────────────────────────────────────────────────────────────────
// OPTIONAL: deploy the contracts WITHOUT Foundry (solc-js + viem).
// Run: npm run contracts:deploy
//
// The Foundry scripts in contracts/script are the canonical ones and are what
// the README shows. This exists so the demo can be set up on a machine with no
// forge installed — handy on a borrowed laptop ten minutes before a talk.
// ─────────────────────────────────────────────────────────────────────────────
import 'dotenv/config'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import solc from 'solc'
import { createPublicClient, createWalletClient, formatUnits, http, parseEther, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { arcTestnet, ENTRY_POINT_V07, MIN_MAX_FEE_PER_GAS } from '../src/config/arc'
import { entryPointAbi } from '../src/config/abis'

const SRC = join(process.cwd(), 'contracts', 'src')
const FILES = ['AccountAbstraction.sol', 'DemoPaymaster.sol', 'Demo7702Account.sol']
const INITIAL_DEPOSIT_18 = parseEther('2') // 2 USDC of sponsorship (18 decimals!)

const input = {
  language: 'Solidity',
  sources: Object.fromEntries(FILES.map((f) => [f, { content: readFileSync(join(SRC, f), 'utf8') }])),
  settings: {
    optimizer: { enabled: true, runs: 200 },
    evmVersion: 'cancun',
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
  },
}

const output = JSON.parse(solc.compile(JSON.stringify(input)))
for (const e of output.errors ?? []) {
  if (e.severity === 'error') throw new Error(e.formattedMessage)
  console.warn(e.formattedMessage.trim())
}

const pick = (file: string, name: string) => {
  const c = output.contracts[file][name]
  return { abi: c.abi, bytecode: `0x${c.evm.bytecode.object}` as Hex }
}
const account7702 = pick('Demo7702Account.sol', 'Demo7702Account')
const paymaster = pick('DemoPaymaster.sol', 'DemoPaymaster')

const deployer = privateKeyToAccount(process.env.PAYMASTER_OWNER_PRIVATE_KEY as Hex)
const publicClient = createPublicClient({ chain: arcTestnet, transport: http() })
const wallet = createWalletClient({ account: deployer, chain: arcTestnet, transport: http() })

// Arc needs maxFeePerGas >= 20 Gwei or the deploy is silently dropped.
const fees = { maxFeePerGas: MIN_MAX_FEE_PER_GAS + MIN_MAX_FEE_PER_GAS / 4n, maxPriorityFeePerGas: 10n ** 9n }

console.log(`deployer ${deployer.address} — ${formatUnits(await publicClient.getBalance({ address: deployer.address }), 18)} USDC`)

async function deploy(label: string, artifact: { abi: unknown; bytecode: Hex }, args: unknown[], value = 0n) {
  const hash = await wallet.deployContract({ abi: artifact.abi as never, bytecode: artifact.bytecode, args: args as never, value, ...fees })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success' || !receipt.contractAddress) throw new Error(`${label} deploy failed: ${hash}`)
  console.log(`${label} -> ${receipt.contractAddress} (gas ${receipt.gasUsed})`)
  return receipt.contractAddress
}

const delegateAddress = await deploy('Demo7702Account', account7702, [])
const paymasterAddress = await deploy('DemoPaymaster', paymaster, [ENTRY_POINT_V07], INITIAL_DEPOSIT_18)

const deposit18 = await publicClient.readContract({
  address: ENTRY_POINT_V07, abi: entryPointAbi, functionName: 'balanceOf', args: [paymasterAddress],
})

console.log(`
# ── add to .env ──────────────────────────────────────────────────────────────
VITE_DEMO_ACCOUNT_ADDRESS=${delegateAddress}
VITE_PAYMASTER_ADDRESS=${paymasterAddress}

paymaster EntryPoint deposit: ${formatUnits(deposit18, 18)} USDC
`)
