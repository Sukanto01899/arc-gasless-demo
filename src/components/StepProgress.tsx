// "1. User signs → 2. Relayer submits → 3. Confirmed", with live state.
export type StepState = 'idle' | 'active' | 'done' | 'error'

const MARK: Record<StepState, string> = { idle: '○', active: '◉', done: '●', error: '✕' }

export function StepProgress({ labels, states }: { labels: string[]; states: StepState[] }) {
  return (
    <ol className="steps">
      {labels.map((label, i) => (
        <li key={label} className={`step step--${states[i] ?? 'idle'}`}>
          <span className="step__mark">{MARK[states[i] ?? 'idle']}</span>
          <span className="step__index">{i + 1}.</span>
          <span className="step__label">{label}</span>
        </li>
      ))}
    </ol>
  )
}
