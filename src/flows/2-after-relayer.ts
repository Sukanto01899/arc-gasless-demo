// ═══════════════════════════════════════════════════════════════════════════
// FLOW 2 — AFTER a relayer (EIP-3009). The user signs an INTENT, not a tx.
// WHY it works: USDC itself implements transferWithAuthorization. The signature
// authorises a specific transfer, and ANYONE may submit it. The submitter pays
// the gas. The user needs zero USDC for gas — only the USDC they are sending.
// Docs: https://docs.arc.io/integrate/relayers-and-paymasters/eip-3009-relayer.md
// ═══════════════════════════════════════════════════════════════════════════
import { parseSignature, parseUnits, toHex, type Hex } from 'viem'
import { arcTestnet, USDC_ADDRESS, USDC_ERC20_DECIMALS } from '../config/arc'
import { publicClient, RECEIVER_ADDRESS, userAccount, userWallet } from '../lib/clients'
import { relayEip3009 } from '../lib/api'
import { formatNative18 } from '../lib/balances'
import type { Flow } from '../lib/types'

const AMOUNT_USDC = '1'

export const afterRelayerFlow: Flow = {
  id: 'after-relayer',
  title: '2 · AFTER Relayer (EIP-3009)',
  tagline: 'The user signs an offchain authorization. The relayer submits it and pays the gas.',
  sourceFile: 'src/flows/2-after-relayer.ts',
  gasPaidBy: 'RELAYER',
  steps: ['User signs EIP-712 authorization (no gas, no tx)', 'Relayer submits it and pays the gas', 'Confirmed onchain'],

  async run(ui) {
    // STEP 1: User signs offchain. No RPC call, no nonce, no gas. Free.
    ui.startStep(0)
    const amount6 = parseUnits(AMOUNT_USDC, USDC_ERC20_DECIMALS)
    const validAfter = 0n
    const validBefore = BigInt(Math.floor(Date.now() / 1000) + 3600) // 1 hour to land
    // WHY a random nonce: an EIP-3009 nonce is NOT the account nonce. It is a
    // one-shot ticket id, so authorizations can be used out of order — and once.
    const nonce = toHex(crypto.getRandomValues(new Uint8Array(32))) as Hex

    const signature = await userWallet.signTypedData({
      account: userAccount,
      // This domain must match USDC's own, byte for byte, or the contract rejects it.
      domain: { name: 'USDC', version: '2', chainId: arcTestnet.id, verifyingContract: USDC_ADDRESS },
      types: {
        TransferWithAuthorization: [
          { name: 'from', type: 'address' }, { name: 'to', type: 'address' },
          { name: 'value', type: 'uint256' }, { name: 'validAfter', type: 'uint256' },
          { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
        ],
      },
      primaryType: 'TransferWithAuthorization',
      message: { from: userAccount.address, to: RECEIVER_ADDRESS, value: amount6, validAfter, validBefore, nonce },
    })
    ui.note('signed offchain — the user has still spent nothing')

    // STEP 2: Hand the authorization to the relayer. USDC wants v, r, s split out.
    ui.startStep(1)
    const { r, s, yParity } = parseSignature(signature)
    const result = await relayEip3009({
      from: userAccount.address, to: RECEIVER_ADDRESS, value6: amount6.toString(),
      validAfter: validAfter.toString(), validBefore: validBefore.toString(), nonce,
      v: yParity + 27, r, s,
    })
    ui.txHash(result.txHash)

    // STEP 3: Confirm, and show who actually paid.
    ui.startStep(2)
    await publicClient.waitForTransactionReceipt({ hash: result.txHash })
    ui.note(`gas used: ${result.gasUsed} · cost: ${formatNative18(BigInt(result.gasCost18))} USDC, paid by the RELAYER`)
  },
}
