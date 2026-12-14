// BEFORE / AFTER balances in native USDC (18 decimals) — the proof of who paid.
import { Fragment } from 'react'
import { formatDelta18, formatNative18, type Party, type Snapshot } from '../lib/balances'

type Props = { parties: Party[]; before: Snapshot | null; after: Snapshot | null; showDeposits?: boolean }

const cell = (value: bigint | undefined) => (value === undefined ? '—' : formatNative18(value))
const direction = (b?: bigint, a?: bigint) =>
  b === undefined || a === undefined ? '' : a < b ? 'delta--down' : a > b ? 'delta--up' : ''

export function BalanceTable({ parties, before, after, showDeposits }: Props) {
  return (
    <table className="balances">
      <caption>All values in native USDC · 18 decimals · gas on Arc is USDC</caption>
      <thead>
        <tr><th>Account</th><th>Before</th><th>After</th><th>Change</th></tr>
      </thead>
      <tbody>
        {parties.map((party) => {
          const b = before?.[party.address]
          const a = after?.[party.address]
          return (
            <Fragment key={party.address}>
              <tr>
                <td>
                  <strong>{party.label}</strong>
                  <span className="balances__role">{party.role}</span>
                  <code className="balances__addr">{party.address}</code>
                </td>
                <td className="num">{cell(b?.native18)}</td>
                <td className="num">{cell(a?.native18)}</td>
                <td className={`num delta ${direction(b?.native18, a?.native18)}`}>
                  {b && a ? formatDelta18(b.native18, a.native18) : '—'}
                </td>
              </tr>
              {showDeposits && (
                // The EntryPoint deposit is the balance ERC-4337 actually spends.
                <tr className="balances__sub">
                  <td>↳ EntryPoint deposit</td>
                  <td className="num">{cell(b?.deposit18)}</td>
                  <td className="num">{cell(a?.deposit18)}</td>
                  <td className={`num delta ${direction(b?.deposit18, a?.deposit18)}`}>
                    {b?.deposit18 !== undefined && a?.deposit18 !== undefined
                      ? formatDelta18(b.deposit18, a.deposit18) : '—'}
                  </td>
                </tr>
              )}
            </Fragment>
          )
        })}
      </tbody>
    </table>
  )
}
