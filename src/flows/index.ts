// All four flows, in demo order. App.tsx renders one tab per entry.
import { beforeRelayerFlow } from './1-before-relayer'
import { afterRelayerFlow } from './2-after-relayer'
import { beforePaymasterFlow } from './3-before-paymaster'
import { afterPaymasterFlow } from './4-after-paymaster'
import type { Flow } from '../lib/types'

export const flows: Flow[] = [beforeRelayerFlow, afterRelayerFlow, beforePaymasterFlow, afterPaymasterFlow]
