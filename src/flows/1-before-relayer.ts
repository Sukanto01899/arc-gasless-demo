// ═══════════════════════════════════════════════════════════════════════════
// FLOW 1 — BEFORE a relayer. The ordinary way. The user signs AND pays.
// WHY start here: it is the baseline. Watch the user's balance drop TWICE —
// once for the 1 USDC they sent, once for the gas. On Arc both are USDC.
// ═══════════════════════════════════════════════════════════════════════════
import { parseUnits } from 'viem'
import { USDC_ADDRESS, USDC_ERC20_DECIMALS } from '../config/arc'
import { usdcAbi } from '../config/abis'
import { publicClient, RECEIVER_ADDRESS, userWallet } from '../lib/clients'
import { arcFees } from '../lib/gas'
import { formatNative18 } from '../lib/balances'
import type { Flow } from '../lib/types'

const AMOUNT_USDC = '1'

export const beforeRelayerFlow: Flow = {
  id: 'before-relayer',
  title: '1 · BEFORE Relayer',
  tagline: 'A normal ERC-20 transfer. The user needs USDC for gas before they can move USDC.',
  sourceFile: 'src/flows/1-before-relayer.ts',
  gasPaidBy: 'USER',
  steps: ['User signs the transaction', 'User broadcasts it and pays the gas', 'Confirmed onchain'],

  async run(ui) {
    // STEP 1: User signs — but this signature is a WHOLE TRANSACTION, not just
    // an intent. It carries a nonce, a gas price and a fee the user must cover.
    ui.startStep(0)
    const amount6 = parseUnits(AMOUNT_USDC, USDC_ERC20_DECIMALS)
    const fees = await arcFees()
    ui.note(`maxFeePerGas: ${fees.maxFeePerGas / 10n ** 9n} Gwei (Arc minimum is 20)`)

    // STEP 2: User broadcasts. The gas is debited from the user's own balance.
    // If the user has 1 USDC and nothing more, this line fails — that is the
    // onboarding cliff the next three flows exist to remove.
    ui.startStep(1)
    const hash = await userWallet.writeContract({
      address: USDC_ADDRESS,
      abi: usdcAbi,
      functionName: 'transfer',
      args: [RECEIVER_ADDRESS, amount6],
      ...fees,
    })
    ui.txHash(hash)

    // STEP 3: Wait for the receipt and show what the gas actually cost.
    ui.startStep(2)
    const receipt = await publicClient.waitForTransactionReceipt({ hash })
    if (receipt.status !== 'success') throw new Error('Transaction reverted onchain')
    const gasCost18 = receipt.gasUsed * receipt.effectiveGasPrice
    ui.note(`gas used: ${receipt.gasUsed} · cost: ${formatNative18(gasCost18)} USDC, paid by the USER`)
  },
}
