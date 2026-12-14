// ─────────────────────────────────────────────────────────────────────────────
// ERC-4337 v0.7 UserOperation building. Flows 3 and 4 differ by ONE field
// (paymasterAndData), so both share this file — open it once, use it twice.
// ─────────────────────────────────────────────────────────────────────────────
import { concat, encodeFunctionData, numberToHex, parseUnits, type Address, type Hex } from 'viem'
import { ENTRY_POINT_V07, USDC_ADDRESS, USDC_ERC20_DECIMALS } from '../config/arc'
import { demoAccountAbi, entryPointAbi, usdcAbi } from '../config/abis'
import { publicClient, RECEIVER_ADDRESS, userAccount, userWallet } from './clients'
import { arcFees } from './gas'

export type UserOp = {
  sender: Address
  nonce: bigint
  initCode: Hex
  callData: Hex
  accountGasLimits: Hex
  preVerificationGas: bigint
  gasFees: Hex
  paymasterAndData: Hex
  signature: Hex
}

// Fixed, generous limits. A real bundler would call eth_estimateUserOperationGas;
// hardcoding keeps the demo deterministic on stage.
const VERIFICATION_GAS_LIMIT = 200_000n
const CALL_GAS_LIMIT = 150_000n
const PRE_VERIFICATION_GAS = 60_000n
const PAYMASTER_VERIFICATION_GAS_LIMIT = 80_000n
const PAYMASTER_POST_OP_GAS_LIMIT = 60_000n

/** v0.7 squeezes two uint128s into one bytes32 to shrink calldata. */
const pack128Pair = (high: bigint, low: bigint): Hex =>
  concat([numberToHex(high, { size: 16 }), numberToHex(low, { size: 16 })])

/** paymasterAndData = address(20) ‖ verificationGasLimit(16) ‖ postOpGasLimit(16) ‖ extra data */
const packPaymaster = (paymaster: Address): Hex =>
  concat([
    paymaster,
    numberToHex(PAYMASTER_VERIFICATION_GAS_LIMIT, { size: 16 }),
    numberToHex(PAYMASTER_POST_OP_GAS_LIMIT, { size: 16 }),
  ])

/** The op both paymaster flows send: "move 1 USDC from me to the receiver". */
export async function buildTransferUserOp(amountUsdc: string, paymaster?: Address): Promise<UserOp> {
  const amount6 = parseUnits(amountUsdc, USDC_ERC20_DECIMALS)
  const fees = await arcFees()
  const nonce = await publicClient.readContract({
    address: ENTRY_POINT_V07, abi: entryPointAbi, functionName: 'getNonce', args: [userAccount.address, 0n],
  })

  return {
    // The sender IS the user's EOA — EIP-7702 means no separate account address.
    sender: userAccount.address,
    nonce,
    initCode: '0x', // nothing to deploy: the 7702 delegation already gave it code
    callData: encodeFunctionData({
      abi: demoAccountAbi,
      functionName: 'execute',
      args: [USDC_ADDRESS, 0n, encodeFunctionData({ abi: usdcAbi, functionName: 'transfer', args: [RECEIVER_ADDRESS, amount6] })],
    }),
    accountGasLimits: pack128Pair(VERIFICATION_GAS_LIMIT, CALL_GAS_LIMIT),
    preVerificationGas: PRE_VERIFICATION_GAS,
    gasFees: pack128Pair(fees.maxPriorityFeePerGas, fees.maxFeePerGas),
    // THE ONE LINE THAT SEPARATES FLOW 3 FROM FLOW 4:
    // empty  -> EntryPoint charges the user's own account
    // filled -> EntryPoint charges the paymaster's deposit
    paymasterAndData: paymaster ? packPaymaster(paymaster) : '0x',
    signature: '0x',
  }
}

/** Ask the EntryPoint for the hash rather than re-implementing its packing. */
export async function signUserOp(op: UserOp): Promise<UserOp> {
  const userOpHash = await publicClient.readContract({
    address: ENTRY_POINT_V07, abi: entryPointAbi, functionName: 'getUserOpHash', args: [op],
  })
  // Demo7702Account verifies a personal_sign signature, so sign the raw hash.
  const signature = await userWallet.signMessage({ account: userAccount, message: { raw: userOpHash } })
  return { ...op, signature }
}

// BigInt doesn't survive JSON, so convert at the HTTP boundary (both ways).
export type WireUserOp = Omit<UserOp, 'nonce' | 'preVerificationGas'> & { nonce: Hex; preVerificationGas: Hex }

export const toWire = (op: UserOp): WireUserOp => ({
  ...op, nonce: numberToHex(op.nonce), preVerificationGas: numberToHex(op.preVerificationGas),
})
export const fromWire = (op: WireUserOp): UserOp => ({
  ...op, nonce: BigInt(op.nonce), preVerificationGas: BigInt(op.preVerificationGas),
})
