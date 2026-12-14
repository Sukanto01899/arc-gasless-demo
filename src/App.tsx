// Four tabs, four flows, one shared card component. Nothing else lives here —
// the interesting code is in src/flows/*.ts, which is what you open on screen.
import { useState } from 'react'
import { arcTestnet, ENTRY_POINT_V07, USDC_ADDRESS } from './config/arc'
import { flows } from './flows'
import { FlowCard } from './components/FlowCard'

export default function App() {
  const [activeId, setActiveId] = useState(flows[0].id)
  const active = flows.find((flow) => flow.id === activeId)!

  return (
    <main className="app">
      <header className="app__head">
        <h1>Gasless USDC on Arc: <em>Relayers vs Paymasters</em></h1>
        <p className="app__meta">
          {arcTestnet.name} · chain {arcTestnet.id} · USDC <code>{USDC_ADDRESS}</code> ·
          EntryPoint v0.7 <code>{ENTRY_POINT_V07}</code>
        </p>
      </header>

      <nav className="tabs">
        {flows.map((flow) => (
          <button
            key={flow.id}
            className={`tab ${flow.id === activeId ? 'tab--active' : ''} tab--${flow.gasPaidBy.toLowerCase()}`}
            onClick={() => setActiveId(flow.id)}
          >
            {flow.title}
          </button>
        ))}
      </nav>

      {/* Remount on tab change so each flow starts from a clean slate. */}
      <FlowCard key={active.id} flow={active} />
    </main>
  )
}
