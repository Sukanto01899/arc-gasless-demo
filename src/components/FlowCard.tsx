// One card per demo flow. Owns its own progress, balances and error state so
// App.tsx stays a list of four identical cards.
import { useEffect, useMemo, useState } from 'react'
import type { Hex } from 'viem'
import { explorerTxUrl } from '../config/arc'
import { readSnapshot, type Party, type Snapshot } from '../lib/balances'
import {
  DEMO_ACCOUNT_ADDRESS, PAYMASTER_ADDRESS, RECEIVER_ADDRESS, RELAYER_ADDRESS, userAccount,
} from '../lib/clients'
import { explainError } from '../lib/errors'
import type { Flow } from '../lib/types'
import { BalanceTable } from './BalanceTable'
import { StepProgress, type StepState } from './StepProgress'

/** Flows 1-2 are sponsored by an EOA relayer; flows 3-4 by a paymaster contract. */
function partiesFor(flow: Flow): Party[] {
  const sponsor: Party = flow.showDeposits
    ? { label: 'Paymaster', role: 'ERC-4337 sponsor contract', address: PAYMASTER_ADDRESS }
    : { label: 'Relayer', role: 'EIP-3009 submitter (EOA)', address: RELAYER_ADDRESS }
  return [
    { label: 'User', role: flow.showDeposits ? 'EOA + EIP-7702 smart account' : 'EOA', address: userAccount.address },
    sponsor,
    { label: 'Receiver', role: 'gets the 1 USDC', address: RECEIVER_ADDRESS },
  ]
}

export function FlowCard({ flow }: { flow: Flow }) {
  const parties = useMemo(() => partiesFor(flow), [flow])
  const [before, setBefore] = useState<Snapshot | null>(null)
  const [after, setAfter] = useState<Snapshot | null>(null)
  const [states, setStates] = useState<StepState[]>(() => flow.steps.map(() => 'idle'))
  const [txHash, setTxHash] = useState<Hex | null>(null)
  const [notes, setNotes] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)
  const [running, setRunning] = useState(false)

  const snapshot = () => readSnapshot(parties, flow.showDeposits)
  useEffect(() => { snapshot().then(setBefore).catch(() => {}) }, [flow.id])

  async function run() {
    setRunning(true); setError(null); setAfter(null); setNotes([]); setTxHash(null)
    setStates(flow.steps.map(() => 'idle'))
    try {
      setBefore(await snapshot())
      await flow.run({
        startStep: (i) => setStates((prev) => prev.map((s, k) => (k < i ? 'done' : k === i ? 'active' : s))),
        txHash: setTxHash,
        note: (message) => setNotes((prev) => [...prev, message]),
      })
      setStates(flow.steps.map(() => 'done'))
    } catch (caught) {
      setError(explainError(caught))
      setStates((prev) => prev.map((s) => (s === 'active' ? 'error' : s)))
    } finally {
      setAfter(await snapshot().catch(() => null))
      setRunning(false)
    }
  }

  return (
    <section className="card">
      <header className="card__head">
        <div>
          <h2>{flow.title}</h2>
          <p className="card__tagline">{flow.tagline}</p>
          <code className="card__file">open: {flow.sourceFile}</code>
        </div>
        <div className={`gaspaid gaspaid--${flow.gasPaidBy.toLowerCase()}`}>
          <small>Gas paid by</small>
          <strong>{flow.gasPaidBy}</strong>
        </div>
      </header>

      <button className="run" onClick={run} disabled={running}>
        {running ? 'Running…' : `Send 1 USDC`}
      </button>

      <StepProgress labels={flow.steps} states={states} />

      {txHash && (
        <p className="tx">
          tx <a href={explorerTxUrl(txHash)} target="_blank" rel="noreferrer"><code>{txHash}</code></a>
        </p>
      )}
      {notes.map((note, i) => <p className="note" key={i}>{note}</p>)}
      {error && <p className="error"><strong>Failed:</strong> {error}</p>}

      <BalanceTable parties={parties} before={before} after={after} showDeposits={flow.showDeposits} />

      {flow.showDeposits && (
        <p className="hint">
          EIP-7702 delegate: <code>{DEMO_ACCOUNT_ADDRESS}</code>
        </p>
      )}
    </section>
  )
}
