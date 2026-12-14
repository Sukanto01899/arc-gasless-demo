// ─────────────────────────────────────────────────────────────────────────────
// ERROR TRANSLATION. Arc + ERC-4337 failures are cryptic; on stage you want one
// sentence that says what actually went wrong. Add cases as you hit them.
//
// The patterns below were taken from REAL Arc testnet responses, not guessed —
// e.g. Arc's blocklist reverts with the string "Blocked address".
// ─────────────────────────────────────────────────────────────────────────────
import { BLOCKLISTED_TEST_ADDRESS } from '../config/arc'

const RULES: [RegExp, string][] = [
  // Arc enforces its blocklist at runtime: the tx is mined, reverts, and the
  // submitter still pays the gas. Check both from and to before relaying.
  [/Blocked address|blocklist|blacklist/i,
    `Blocked address. Arc reverts any transfer touching a blocklisted address — ${BLOCKLISTED_TEST_ADDRESS} is blocklisted on testnet on purpose. If this got mined, the submitter still paid the gas; the relayer simulates first precisely to avoid that.`],
  [/Zero address not allowed/i, 'Arc rejects value transfers to 0x0. Send to a real address.'],
  [/transfer amount exceeds balance|insufficient balance/i, 'Not enough USDC to transfer. Top up at https://faucet.circle.com'],
  [/insufficient funds/i, 'Not enough native USDC to pay gas. On Arc gas IS USDC — top up at https://faucet.circle.com'],
  [/underpriced|fee cap|max fee per gas less/i, 'Fee too low. Arc requires maxFeePerGas ≥ 20 Gwei or the mempool silently drops the tx.'],
  [/timed out|Timed out while waiting/i, 'No receipt. On Arc this almost always means maxFeePerGas was under 20 Gwei, so the tx was dropped instead of rejected.'],
  [/invalid signature|EIP2612|FiatTokenV2: invalid signature/i, 'USDC rejected the EIP-3009 signature. The EIP-712 domain must be exactly name "USDC", version "2", chainId 5042002, verifyingContract = the USDC address. Run `npm run preflight` to compare it against the onchain DOMAIN_SEPARATOR.'],
  [/authorization is used|nonce already used/i, 'That EIP-3009 nonce was already used. Each authorization is a one-shot ticket — generate a fresh random bytes32.'],
  // ERC-4337 EntryPoint error codes, in the order you will actually meet them.
  [/AA21/, 'AA21: the account did not pay the prefund. The user needs more native USDC (flow 3), or you forgot to attach the paymaster (flow 4).'],
  [/AA23|AA24/, 'AA23/AA24: signature rejected. Either the EIP-7702 delegation is not in place, or the UserOperation was signed with the wrong key.'],
  [/AA25/, 'AA25: invalid account nonce — this UserOperation nonce was already used. Re-read it from EntryPoint.getNonce.'],
  [/AA31|AA33/, 'AA31/AA33: the paymaster deposit is too low. Run `npm run paymaster:fund -- 5` to top it up.'],
  [/AA10|AA20/, 'AA10/AA20: the sender has no code. The EIP-7702 authorization did not apply — its nonce must match the EOA nonce at execution time. Just run the flow again.'],
  [/AA9[0-9]/, 'AA9x: the inner call reverted. The UserOperation was paid for, but the USDC transfer itself failed.'],
]

export function explainError(error: unknown): string {
  const e = error as { shortMessage?: string; details?: string; message?: string }
  // viem spreads the useful bits across several fields; search all of them, so
  // a revert reason nested three causes deep still matches.
  const haystack = [e?.shortMessage, e?.details, e?.message, String(error)].filter(Boolean).join('\n')

  for (const [pattern, message] of RULES) if (pattern.test(haystack)) return message

  // No rule matched: fall back to viem's shortMessage, which already contains
  // the revert reason, collapsed onto one line so it fits in the UI.
  const fallback = e?.shortMessage ?? e?.details ?? e?.message ?? String(error)
  return fallback.replace(/\s*\n\s*/g, ' ').trim() || 'Unknown error'
}
