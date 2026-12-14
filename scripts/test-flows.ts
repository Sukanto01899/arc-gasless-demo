// ─────────────────────────────────────────────────────────────────────────────
// SMOKE TEST — runs all four flows headlessly against Arc testnet.
// Run (with the server up):  npm run dev     # in another terminal
//                            npm run test:flows
//
// It imports the SAME flow files the UI uses, so if this passes, the buttons
// work. Run it once before the talk; it spends ~4 USDC of testnet money.
// Pass a flow number to run just one:  npm run test:flows -- 4
// ─────────────────────────────────────────────────────────────────────────────
import 'dotenv/config'
import { formatUnits } from 'viem'
import { flows } from '../src/flows'
import { readSnapshot, type Party } from '../src/lib/balances'
import { explainError } from '../src/lib/errors'
import { explorerTxUrl } from '../src/config/arc'
import {
  PAYMASTER_ADDRESS, RECEIVER_ADDRESS, RELAYER_ADDRESS, userAccount,
} from '../src/lib/clients'

const only = process.argv[2]
const fmt = (v?: bigint) => (v === undefined ? '—' : formatUnits(v, 18).padEnd(22))
let failed = 0

for (const [index, flow] of flows.entries()) {
  if (only && String(index + 1) !== only) continue

  const parties: Party[] = [
    { label: 'User', role: '', address: userAccount.address },
    flow.showDeposits
      ? { label: 'Paymaster', role: '', address: PAYMASTER_ADDRESS }
      : { label: 'Relayer', role: '', address: RELAYER_ADDRESS },
    { label: 'Receiver', role: '', address: RECEIVER_ADDRESS },
  ]

  console.log(`\n${'═'.repeat(78)}\n${flow.title}  —  expects gas paid by ${flow.gasPaidBy}\n${'═'.repeat(78)}`)

  const before = await readSnapshot(parties, flow.showDeposits)
  try {
    await flow.run({
      startStep: (i) => console.log(`  ${i + 1}. ${flow.steps[i]}`),
      txHash: (hash) => console.log(`     tx: ${explorerTxUrl(hash)}`),
      note: (message) => console.log(`     ${message}`),
    })
    const after = await readSnapshot(parties, flow.showDeposits)
    console.log(`\n  ${'account'.padEnd(11)}${'before'.padEnd(22)}${'after'.padEnd(22)}change`)
    for (const party of parties) {
      const b = before[party.address], a = after[party.address]
      const diff = a.native18 - b.native18
      console.log(`  ${party.label.padEnd(11)}${fmt(b.native18)}${fmt(a.native18)}${diff >= 0n ? '+' : '-'}${formatUnits(diff < 0n ? -diff : diff, 18)}`)
      if (flow.showDeposits && b.deposit18 !== undefined && a.deposit18 !== undefined) {
        const dd = a.deposit18 - b.deposit18
        console.log(`  ${'  ↳deposit'.padEnd(11)}${fmt(b.deposit18)}${fmt(a.deposit18)}${dd >= 0n ? '+' : '-'}${formatUnits(dd < 0n ? -dd : dd, 18)}`)
      }
    }
    console.log(`\n  PASS ${flow.title}`)
  } catch (error) {
    failed++
    console.log(`\n  FAIL ${flow.title}\n       ${explainError(error)}`)
  }
}

console.log(failed === 0 ? '\nall requested flows passed\n' : `\n${failed} flow(s) failed\n`)
process.exit(failed === 0 ? 0 : 1)
