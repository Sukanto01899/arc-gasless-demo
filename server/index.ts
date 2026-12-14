// Wiring only: CORS for the Vite dev server, JSON bodies, two routers.
import cors from 'cors'
import express from 'express'
import { relayerRouter } from './relayer'
import { bundlerRouter } from './bundler'
import { relayerAccount, publicClient } from './wallets'
import { formatUnits } from 'viem'

const PORT = Number(process.env.PORT ?? 8787)

const app = express()
app.use(cors())
app.use(express.json())
app.use(relayerRouter)
app.use(bundlerRouter)
app.get('/api/health', (_req, res) => res.json({ ok: true, relayer: relayerAccount.address }))

app.listen(PORT, async () => {
  const balance18 = await publicClient.getBalance({ address: relayerAccount.address })
  console.log(`relayer + bundler listening on http://localhost:${PORT}`)
  console.log(`  address: ${relayerAccount.address}`)
  console.log(`  balance: ${formatUnits(balance18, 18)} USDC (this is the gas budget)`)
  if (balance18 === 0n) console.warn('  ⚠️  no USDC — fund it at https://faucet.circle.com or flows 2-4 will fail')
})
