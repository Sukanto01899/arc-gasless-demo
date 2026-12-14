// ─────────────────────────────────────────────────────────────────────────────
// PREFLIGHT — run this before the talk: npm run preflight
// Checks the two things that silently break the demo, using read-only calls
// that cost nothing and work even with empty wallets:
//   1. our EIP-712 domain matches USDC's own DOMAIN_SEPARATOR, byte for byte
//   2. EntryPoint v0.7 is live and hashes our UserOperation shape
// ─────────────────────────────────────────────────────────────────────────────
import 'dotenv/config'
import { createPublicClient, hashDomain, http, keccak256, numberToHex, concat, toHex, type Address, type Hex } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { arcTestnet, ENTRY_POINT_V07, MIN_MAX_FEE_PER_GAS, USDC_ADDRESS } from '../src/config/arc'
import { entryPointAbi } from '../src/config/abis'

const client = createPublicClient({ chain: arcTestnet, transport: http() })
let failures = 0
const check = (ok: boolean, label: string, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `\n        ${detail}` : ''}`)
  if (!ok) failures++
}

// ── chain ────────────────────────────────────────────────────────────────────
const chainId = await client.getChainId()
check(chainId === 5042002, `chain id is 5042002`, `got ${chainId}`)

const fees = await client.estimateFeesPerGas()
check(
  (fees.maxFeePerGas ?? 0n) >= MIN_MAX_FEE_PER_GAS,
  'suggested maxFeePerGas clears Arc 20 Gwei floor',
  `suggested ${(fees.maxFeePerGas ?? 0n) / 10n ** 9n} Gwei — src/lib/gas.ts clamps if not`,
)

// ── 1. EIP-712 domain ────────────────────────────────────────────────────────
// USDC exposes its own domain separator. If ours differs by a single byte,
// transferWithAuthorization rejects every signature we produce.
const onchainSeparator = await client.readContract({
  address: USDC_ADDRESS,
  abi: [{ type: 'function', name: 'DOMAIN_SEPARATOR', stateMutability: 'view', inputs: [], outputs: [{ type: 'bytes32' }] }] as const,
  functionName: 'DOMAIN_SEPARATOR',
})
const ourSeparator = hashDomain({
  domain: { name: 'USDC', version: '2', chainId: BigInt(arcTestnet.id), verifyingContract: USDC_ADDRESS },
  types: { EIP712Domain: [
    { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
    { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
  ] },
})
check(onchainSeparator === ourSeparator, 'EIP-712 domain matches USDC on Arc', `onchain ${onchainSeparator}\n        ours    ${ourSeparator}`)

// ── 2. EntryPoint v0.7 ───────────────────────────────────────────────────────
const code = await client.getCode({ address: ENTRY_POINT_V07 })
check(!!code && code !== '0x', 'EntryPoint v0.7 is deployed', `${((code?.length ?? 2) - 2) / 2} bytes at ${ENTRY_POINT_V07}`)

const pack = (hi: bigint, lo: bigint): Hex => concat([numberToHex(hi, { size: 16 }), numberToHex(lo, { size: 16 })])
const probeOp = {
  sender: '0x0000000000000000000000000000000000000001' as Address, nonce: 0n,
  initCode: '0x' as Hex, callData: '0x' as Hex,
  accountGasLimits: pack(200_000n, 150_000n), preVerificationGas: 60_000n,
  gasFees: pack(10n ** 9n, MIN_MAX_FEE_PER_GAS), paymasterAndData: '0x' as Hex, signature: '0x' as Hex,
}
const userOpHash = await client.readContract({
  address: ENTRY_POINT_V07, abi: entryPointAbi, functionName: 'getUserOpHash', args: [probeOp],
})
check(/^0x[0-9a-f]{64}$/.test(userOpHash), 'EntryPoint accepts our PackedUserOperation shape', `hash ${userOpHash}`)

// ── 3. EIP-7702 delegation + ERC-1271 ───────────────────────────────────────
// This is the subtle one. A delegated EOA HAS CODE, so USDC stops using
// ecrecover on its EIP-3009 signatures and asks the account to validate them
// itself via ERC-1271. Miss that and flow 2 dies with "invalid signature" the
// moment anyone has run flow 3 or 4. This check catches it before the audience does.
const userKey = process.env.VITE_USER_PRIVATE_KEY as Hex | undefined
const delegate = process.env.VITE_DEMO_ACCOUNT_ADDRESS as Address | undefined
if (userKey && delegate) {
  const user = privateKeyToAccount(userKey)
  const userCode = await client.getCode({ address: user.address })
  if (!userCode || userCode === '0x') {
    console.log('SKIP  user EOA is not delegated yet (run flow 3 or 4 once)')
  } else {
    // EIP-7702 installs exactly this: the marker 0xef0100 + the delegate address.
    check(
      userCode.toLowerCase() === `0xef0100${delegate.slice(2).toLowerCase()}`,
      'user EOA delegates to VITE_DEMO_ACCOUNT_ADDRESS',
      `code ${userCode}`,
    )
    const digest = keccak256(toHex('arc-gasless-demo preflight'))
    const magic = await client.readContract({
      address: user.address,
      abi: [{ type: 'function', name: 'isValidSignature', stateMutability: 'view',
        inputs: [{ type: 'bytes32' }, { type: 'bytes' }], outputs: [{ type: 'bytes4' }] }] as const,
      functionName: 'isValidSignature',
      // sign() is a RAW secp256k1 signature — no EIP-191 prefix, which is what
      // ERC-1271 callers such as USDC's SignatureChecker pass in.
      args: [digest, await user.sign({ hash: digest })],
    })
    check(magic === '0x1626ba7e', 'delegated account answers ERC-1271 (USDC will accept its EIP-3009 signatures)', `returned ${magic}`)
  }
}

// ── deployed demo contracts, if .env has them ───────────────────────────────
for (const name of ['VITE_DEMO_ACCOUNT_ADDRESS', 'VITE_PAYMASTER_ADDRESS'] as const) {
  const address = process.env[name] as Hex | undefined
  if (!address) { console.log(`SKIP  ${name} not set yet (deploy step 4)`); continue }
  const deployed = await client.getCode({ address })
  check(!!deployed && deployed !== '0x', `${name} has code`, address)
}

console.log(failures === 0 ? '\nall preflight checks passed\n' : `\n${failures} check(s) failed\n`)
process.exit(failures === 0 ? 0 : 1)
