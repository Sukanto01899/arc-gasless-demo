// ═══════════════════════════════════════════════════════════════════════════
// THE BUNDLER (flows 3 & 4) — about 40 lines of it.
//
// WHY WE WROTE OUR OWN: Arc's docs point at Pimlico for bundling and publish no
// public Arc-testnet bundler URL. Rather than depend on a third-party service
// during a live talk, we call EntryPoint.handleOps ourselves. That is all a
// bundler fundamentally is: an EOA that submits other people's UserOperations
// and gets reimbursed by the EntryPoint.
//
// What a REAL bundler adds on top: a mempool, eth_estimateUserOperationGas,
// validation simulation with state-override tracing, bundling many ops into one
// transaction, reputation/throttling for paymasters, and resubmission logic.
// We skip all of it — one op per transaction, straight to chain.
// ═══════════════════════════════════════════════════════════════════════════
import { Router } from 'express'
import { decodeErrorResult, parseEventLogs, parseGwei, type Hex } from 'viem'
import { ENTRY_POINT_V07, MIN_MAX_FEE_PER_GAS } from '../src/config/arc'
import { entryPointAbi } from '../src/config/abis'
import { bundlerAccount, bundlerWallet, publicClient } from './wallets'

export const bundlerRouter = Router()

/**
 * Makes the revert reason readable. It arrives ABI-encoded and often NESTED:
 * our account wraps the inner failure in ExecuteFailed(bytes), which itself
 * holds the plain Error(string). So unwrap until we reach a human string —
 * otherwise the UI shows a wall of hex instead of "Blocked address".
 */
function decodeRevertReason(data: Hex, depth = 0): string {
  if (!data || data === '0x' || depth > 3) return data || '(no reason)'
  try {
    const decoded = decodeErrorResult({
      abi: [
        { type: 'error', name: 'Error', inputs: [{ type: 'string' }] },
        { type: 'error', name: 'ExecuteFailed', inputs: [{ name: 'returnData', type: 'bytes' }] },
      ],
      data,
    })
    if (decoded.errorName === 'ExecuteFailed') return decodeRevertReason(decoded.args[0] as Hex, depth + 1)
    return String(decoded.args?.[0] ?? data)
  } catch {
    return data
  }
}

/** Fallback when estimation fails — generous, since one op is cheap anyway. */
const FALLBACK_TX_GAS = 1_200_000n

bundlerRouter.post('/api/bundle', async (req, res) => {
  try {
    const wire = req.body.userOp
    const userOp = { ...wire, nonce: BigInt(wire.nonce), preVerificationGas: BigInt(wire.preVerificationGas) }

    // The user's EIP-7702 authorization rides along in OUR transaction. The
    // user signed it for free; we pay the gas to apply it. That is why flow 4
    // is gasless end to end, delegation included.
    const a = req.body.authorization
    const authorizationList = [
      { address: a.address, chainId: a.chainId, nonce: a.nonce, r: a.r, s: a.s, yParity: a.yParity },
    ]

    const suggested = await publicClient.estimateFeesPerGas()
    const maxFeePerGas = suggested.maxFeePerGas && suggested.maxFeePerGas > MIN_MAX_FEE_PER_GAS
      ? suggested.maxFeePerGas
      : MIN_MAX_FEE_PER_GAS
    const maxPriorityFeePerGas = suggested.maxPriorityFeePerGas ?? parseGwei('1')

    // handleOps(ops[], beneficiary). The beneficiary is who gets refunded —
    // us, the bundler. That refund is the whole economic model.
    const call = {
      address: ENTRY_POINT_V07, abi: entryPointAbi, functionName: 'handleOps',
      args: [[userOp], bundlerAccount.address], authorizationList,
      maxFeePerGas, maxPriorityFeePerGas,
    } as const

    let gas = FALLBACK_TX_GAS
    try {
      gas = (await publicClient.estimateContractGas({ ...call, account: bundlerAccount })) * 12n / 10n
    } catch (estimationError) {
      // Surface AA errors here — this is where bad signatures and empty
      // paymaster deposits show up, before we spend anything.
      console.warn('[bundler] gas estimation failed, using fallback:', estimationError)
    }

    const txHash = await bundlerWallet.writeContract({ ...call, gas })
    const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash })
    const gasCost18 = receipt.gasUsed * receipt.effectiveGasPrice
    console.log(`[bundler] ${txHash} status=${receipt.status} gas=${receipt.gasUsed}`)

    if (receipt.status !== 'success') throw new Error(`handleOps reverted (tx ${txHash})`)

    // ⚠️ A successful handleOps does NOT mean the user's call worked. EntryPoint
    // charges for the op either way and records the outcome in an event, so a
    // bundler that only checks receipt.status reports failures as successes.
    const logs = parseEventLogs({ abi: entryPointAbi, logs: receipt.logs })
    const opEvent = logs.find((log) => log.eventName === 'UserOperationEvent')
    const revert = logs.find((log) => log.eventName === 'UserOperationRevertReason')
    const reason = revert ? decodeRevertReason(revert.args.revertReason) : undefined

    res.json({
      txHash,
      gasUsed: receipt.gasUsed.toString(),
      gasCost18: gasCost18.toString(),
      // What EntryPoint actually charged the account or the paymaster.
      actualGasCost18: (opEvent?.args.actualGasCost ?? 0n).toString(),
      success: opEvent?.args.success ?? false,
      revertReason: reason,
    })
  } catch (error) {
    console.error('[bundler] failed:', error)
    res.status(400).json({ error: error instanceof Error ? error.message : String(error) })
  }
})
