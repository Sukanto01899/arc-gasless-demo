import type { Hex } from 'viem'

/** Who ends up poorer after the transaction. The whole point of the talk. */
export type GasPayer = 'USER' | 'RELAYER' | 'PAYMASTER'

/** Handed to a flow so it can report progress while it runs. */
export type FlowUi = {
  /** Mark step `i` (0-based) as the one happening right now. */
  startStep: (i: number) => void
  /** Show a tx hash + explorer link as soon as we have one. */
  txHash: (hash: Hex) => void
  /** One line of extra detail, e.g. "gas used: 65,432". */
  note: (message: string) => void
}

/** Every demo flow looks like this, so App.tsx can render all four identically. */
export type Flow = {
  id: string
  title: string
  tagline: string
  /** Source file to open on screen while this flow runs. */
  sourceFile: string
  gasPaidBy: GasPayer
  /** Labels for StepProgress, in order. */
  steps: string[]
  /** Flows 3 & 4 also need the EntryPoint deposit column to make sense. */
  showDeposits?: boolean
  run: (ui: FlowUi) => Promise<void>
}
