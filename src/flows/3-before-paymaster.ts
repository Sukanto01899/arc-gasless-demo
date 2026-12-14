// ═══════════════════════════════════════════════════════════════════════════
// FLOW 3 — BEFORE a paymaster. Full ERC-4337, but nobody sponsors anything.
// The user's EOA becomes a smart account via EIP-7702 and sends a
// UserOperation. A bundler broadcasts it — yet the GAS still comes out of the
// user's own USDC, because EntryPoint takes a prefund from the account itself.
// WHY show this: account abstraction alone is NOT gasless. Sponsorship is.
// ═══════════════════════════════════════════════════════════════════════════
import { DEMO_ACCOUNT_ADDRESS, publicClient, userAccount, userWallet } from '../lib/clients'
import { buildTransferUserOp, signUserOp, toWire } from '../lib/userop'
import { submitUserOp } from '../lib/api'
import { formatNative18 } from '../lib/balances'
import type { Flow } from '../lib/types'

const AMOUNT_USDC = '1'

export const beforePaymasterFlow: Flow = {
  id: 'before-paymaster',
  title: '3 · BEFORE Paymaster',
  tagline: 'A real UserOperation with no paymaster. EntryPoint charges the user’s own account.',
  sourceFile: 'src/flows/3-before-paymaster.ts',
  gasPaidBy: 'USER',
  showDeposits: true,
  steps: [
    'User signs an EIP-7702 authorization (offchain)',
    'User signs the UserOperation (offchain)',
    'Bundler calls EntryPoint.handleOps',
    'EntryPoint takes the prefund from the USER',
  ],

  async run(ui) {
    // STEP 1: Point the EOA at our account contract. Signing is free; the
    // bundler will carry this authorization inside its own transaction, so even
    // "becoming a smart account" costs the user nothing.
    ui.startStep(0)
    const authorization = await userWallet.signAuthorization({
      account: userAccount,
      address: DEMO_ACCOUNT_ADDRESS,
    })
    ui.note(`delegating to ${DEMO_ACCOUNT_ADDRESS} at EOA nonce ${authorization.nonce}`)

    // STEP 2: Build and sign the UserOperation. NOTE the missing argument:
    // no paymaster. That single omission is what makes this the "before" flow.
    ui.startStep(1)
    const userOp = await signUserOp(await buildTransferUserOp(AMOUNT_USDC /* no paymaster */))

    // STEP 3: Our own minimal bundler submits it. It fronts the transaction fee
    // and is reimbursed by EntryPoint out of the account's prefund.
    ui.startStep(2)
    const result = await submitUserOp({
      userOp: toWire(userOp),
      authorization: {
        address: authorization.address, chainId: authorization.chainId, nonce: authorization.nonce,
        r: authorization.r, s: authorization.s, yParity: authorization.yParity!,
      },
    })
    ui.txHash(result.txHash)

    // STEP 4: Confirm. The user's native USDC went down — look at the deposit
    // column too: the unused part of the prefund is parked in the EntryPoint.
    ui.startStep(3)
    await publicClient.waitForTransactionReceipt({ hash: result.txHash })

    // handleOps succeeds even when the inner call reverts, so we must check
    // the op's OWN outcome. Without this a failed transfer looks like success.
    if (!result.success) throw new Error(`UserOperation was paid for, but the call reverted: ${result.revertReason}`)

    // actualGasCost is what EntryPoint charged, not what our tx happened to cost.
    ui.note(`gas used: ${result.gasUsed} · EntryPoint charged ${formatNative18(BigInt(result.actualGasCost18))} USDC to the USER's account`)
  },
}
