// ═══════════════════════════════════════════════════════════════════════════
// FLOW 4 — AFTER a paymaster (ERC-4337, EntryPoint v0.7).
// IDENTICAL to flow 3 except for ONE argument: we attach a paymaster. Now
// EntryPoint charges the PAYMASTER's deposit instead of the user's balance.
// The user ends the flow having spent exactly 1 USDC — the amount they sent.
// Docs: https://docs.arc.io/integrate/relayers-and-paymasters/deploy-a-paymaster.md
// ═══════════════════════════════════════════════════════════════════════════
import { DEMO_ACCOUNT_ADDRESS, PAYMASTER_ADDRESS, publicClient, userAccount, userWallet } from '../lib/clients'
import { buildTransferUserOp, signUserOp, toWire } from '../lib/userop'
import { submitUserOp } from '../lib/api'
import { formatNative18 } from '../lib/balances'
import type { Flow } from '../lib/types'

const AMOUNT_USDC = '1'

export const afterPaymasterFlow: Flow = {
  id: 'after-paymaster',
  title: '4 · AFTER Paymaster (ERC-4337)',
  tagline: 'The same UserOperation, with paymasterAndData set. The paymaster’s deposit pays the gas.',
  sourceFile: 'src/flows/4-after-paymaster.ts',
  gasPaidBy: 'PAYMASTER',
  showDeposits: true,
  steps: [
    'User signs an EIP-7702 authorization (offchain)',
    'User signs the UserOperation with paymasterAndData (offchain)',
    'Bundler calls EntryPoint.handleOps',
    'EntryPoint charges the PAYMASTER’s deposit',
  ],

  async run(ui) {
    // STEP 1: Same free delegation signature as flow 3.
    ui.startStep(0)
    const authorization = await userWallet.signAuthorization({
      account: userAccount,
      address: DEMO_ACCOUNT_ADDRESS,
    })

    // STEP 2: THE DIFFERENCE. Passing a paymaster fills paymasterAndData, so
    // EntryPoint asks the paymaster "will you pay?" during validation. Because
    // the paymaster covers the prefund, the account is never asked for funds.
    ui.startStep(1)
    const userOp = await signUserOp(await buildTransferUserOp(AMOUNT_USDC, PAYMASTER_ADDRESS))
    ui.note(`paymasterAndData: ${userOp.paymasterAndData.slice(0, 46)}…`)

    // STEP 3: Same bundler, same handleOps call. Nothing about submission changed.
    ui.startStep(2)
    const result = await submitUserOp({
      userOp: toWire(userOp),
      authorization: {
        address: authorization.address, chainId: authorization.chainId, nonce: authorization.nonce,
        r: authorization.r, s: authorization.s, yParity: authorization.yParity!,
      },
    })
    ui.txHash(result.txHash)

    // STEP 4: Confirm. Watch the paymaster's EntryPoint deposit fall while the
    // user's USDC balance only drops by the 1 USDC they actually sent.
    ui.startStep(3)
    await publicClient.waitForTransactionReceipt({ hash: result.txHash })

    // handleOps succeeds even when the inner call reverts, so we must check
    // the op's OWN outcome. Without this a failed transfer looks like success.
    if (!result.success) throw new Error(`UserOperation was paid for, but the call reverted: ${result.revertReason}`)

    // actualGasCost is what EntryPoint charged, not what our tx happened to cost.
    ui.note(`gas used: ${result.gasUsed} · EntryPoint charged ${formatNative18(BigInt(result.actualGasCost18))} USDC to the PAYMASTER`)
  },
}
