// ═══════════════════════════════════════════════════════════════════════════
// THE RELAYER (flow 2). One endpoint. It takes an EIP-3009 authorization the
// user signed offchain, submits it to USDC, and pays the gas from its own USDC.
// Docs: https://docs.arc.io/integrate/relayers-and-paymasters/eip-3009-relayer.md
// ═══════════════════════════════════════════════════════════════════════════
import { Router } from 'express'
import { parseGwei, type Hex } from 'viem'
import { MIN_MAX_FEE_PER_GAS, USDC_ADDRESS } from '../src/config/arc'
import { usdcAbi } from '../src/config/abis'
import { publicClient, relayerAccount, relayerWallet } from './wallets'

export const relayerRouter = Router()

relayerRouter.post('/api/relay-3009', async (req, res) => {
  const b = req.body
  try {
    // The 9 arguments USDC.transferWithAuthorization wants, in order.
    const args = [
      b.from as Hex, b.to as Hex, BigInt(b.value6),
      BigInt(b.validAfter), BigInt(b.validBefore), b.nonce as Hex,
      Number(b.v), b.r as Hex, b.s as Hex,
    ] as const

    // STEP 1: Simulate first. A relayer that skips this pays gas for reverts —
    // and on Arc a transfer touching a blocklisted address DOES revert while
    // still consuming the relayer's gas. Simulation is free; reverts are not.
    await publicClient.simulateContract({
      address: USDC_ADDRESS, abi: usdcAbi, functionName: 'transferWithAuthorization',
      args, account: relayerAccount,
    })

    // STEP 2: Price it. Arc drops anything under 20 Gwei without telling you.
    const suggested = await publicClient.estimateFeesPerGas()
    const maxFeePerGas = suggested.maxFeePerGas && suggested.maxFeePerGas > MIN_MAX_FEE_PER_GAS
      ? suggested.maxFeePerGas
      : MIN_MAX_FEE_PER_GAS
    const maxPriorityFeePerGas = suggested.maxPriorityFeePerGas ?? parseGwei('1')

    // STEP 3: Submit. From here on the relayer's USDC is at risk, not the user's.
    const txHash = await relayerWallet.writeContract({
      address: USDC_ADDRESS, abi: usdcAbi, functionName: 'transferWithAuthorization',
      args, maxFeePerGas, maxPriorityFeePerGas,
    })

    // STEP 4: Bill it. gasUsed * effectiveGasPrice is native USDC (18 dp).
    // Divide by 10**12 to express the same cost in ERC-20 USDC (6 dp).
    const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash })
    const gasCost18 = receipt.gasUsed * receipt.effectiveGasPrice
    console.log(`[relayer] ${txHash} status=${receipt.status} gas=${receipt.gasUsed} cost18=${gasCost18}`)

    res.json({ txHash, gasUsed: receipt.gasUsed.toString(), gasCost18: gasCost18.toString() })
  } catch (error) {
    console.error('[relayer] failed:', error)
    res.status(400).json({ error: error instanceof Error ? `${error.message}` : String(error) })
  }
})
