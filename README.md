# Gasless USDC on Arc: Relayers vs Paymasters

A live-demo project for Arc testnet. Four flows, side by side, each answering one
question: **who pays the gas?**

On Arc the gas token *is* USDC, which makes the question unusually concrete — the
same asset the user is sending is the asset the gas comes out of. Every flow
shows a BEFORE/AFTER balance table so the audience can watch the money move.

| # | Flow | User signs | Who pays gas | Mechanism |
|---|------|-----------|--------------|-----------|
| 1 | BEFORE Relayer | a whole transaction | **USER** | plain `USDC.transfer` |
| 2 | AFTER Relayer | an offchain authorization | **RELAYER** | EIP-3009 `transferWithAuthorization` |
| 3 | BEFORE Paymaster | a UserOperation | **USER** | ERC-4337, no sponsor |
| 4 | AFTER Paymaster | a UserOperation | **PAYMASTER** | ERC-4337 + `paymasterAndData` |

The punchline is flows 3 vs 4: they are the *same* UserOperation. One field
differs. That field decides who goes broke.

---

## Arc testnet facts (all taken from the docs, none guessed)

| Thing | Value |
|---|---|
| RPC | `https://rpc.testnet.arc.io` |
| Chain ID | `5042002` |
| Explorer | https://explorer.testnet.arc.io |
| USDC (ERC-20 interface, 6 dp) | `0x3600000000000000000000000000000000000000` |
| EntryPoint v0.7 | `0x0000000071727De22E5E9d8BAf0edAc6f37da032` |
| Faucet | https://faucet.circle.com |
| Blocklisted test address | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` |

Three Arc behaviours this project has to respect:

1. **USDC is the gas token, with two decimal views.** The *native* balance is
   18-decimal (`eth_getBalance`, `msg.value`, gas). The *ERC-20* interface is
   6-decimal (`balanceOf`, `transfer`). One balance, two views:
   `native18 / 10**12 == usdc6`. Every variable in this repo says which it is
   (`amount6`, `gasCost18`).
2. **Minimum base fee is 20 Gwei, and cheaper transactions are silently
   dropped** — no receipt, no error, nothing. See [`src/lib/gas.ts`](src/lib/gas.ts).
3. **The blocklist is enforced at runtime.** A transfer touching a blocklisted
   address reverts *and still burns the submitter's gas*, which is why the
   relayer simulates before it submits.

Sources: [relayers-and-paymasters](https://docs.arc.io/integrate/relayers-and-paymasters.md),
[eip-3009-relayer](https://docs.arc.io/integrate/relayers-and-paymasters/eip-3009-relayer.md),
[deploy-a-paymaster](https://docs.arc.io/integrate/relayers-and-paymasters/deploy-a-paymaster.md),
[contract-addresses](https://docs.arc.io/arc/references/contract-addresses.md),
[evm-differences](https://docs.arc.io/arc/references/evm-differences.md).

---

## Setup

### 1. Install

```bash
npm install
```

### 2. Create the demo wallets

```bash
npm run wallets:new
```

Paste the printed block into `.env` (copy `.env.example` first if you like). It
generates four throwaway testnet wallets: **user**, **relayer** (which also acts
as the bundler), **paymaster owner**, and a **receiver** that needs no funds.

### 3. Fund them from the faucet

Go to **https://faucet.circle.com**, pick network **Arc Testnet**, token
**USDC**, and drip to these three addresses (`npm run wallets:new` prints them):

- the **user** — needs ~5 USDC (it pays its own gas in flows 1 and 3)
- the **relayer** — needs ~5 USDC (this is the entire gas budget for flow 2)
- the **paymaster owner** — needs ~10 USDC (it funds the paymaster's deposit)

Check what landed:

```bash
npm run wallets:check
```

### 4. Deploy the contracts

With Foundry (canonical):

```bash
cd contracts
forge install foundry-rs/forge-std        # needs git; one-time
forge script script/Deploy.s.sol \
  --rpc-url arc_testnet --broadcast \
  --private-key $PAYMASTER_OWNER_PRIVATE_KEY \
  --with-gas-price 25gwei
```

Without Foundry (same contracts, solc-js + viem):

```bash
npm run contracts:deploy
```

Either way, copy the two printed addresses into `.env`:

```
VITE_DEMO_ACCOUNT_ADDRESS=0x...   # the shared EIP-7702 delegate
VITE_PAYMASTER_ADDRESS=0x...      # the sponsor
```

To top the paymaster up again mid-demo (it is just USDC, and it runs out):

```bash
npm run paymaster:fund -- 5
# or: PAYMASTER_ADDRESS=0x... TOP_UP_USDC=5 forge script script/FundPaymaster.s.sol \
#       --rpc-url arc_testnet --broadcast --private-key $PAYMASTER_OWNER_PRIVATE_KEY --with-gas-price 25gwei
```

### 5. Run

```bash
npm run dev
```

Frontend on http://localhost:5173, relayer + bundler on http://localhost:8787.

### 6. Verify before you present

```bash
npm run preflight     # read-only, costs nothing, no funds needed
npm run test:flows    # runs all four flows headlessly (~4 USDC of testnet money)
```

`preflight` checks the things that silently break the demo: the chain id, the
20 Gwei fee floor, that our EIP-712 domain matches USDC's **onchain**
`DOMAIN_SEPARATOR` byte for byte, that EntryPoint accepts our
`PackedUserOperation` shape, that the EIP-7702 delegation points where `.env`
says, and that the delegated account answers ERC-1271.

`test:flows` imports the **same** flow files the UI uses, so if it passes, the
buttons work. Run one flow with `npm run test:flows -- 4`.

---

## Live demo script

Each card names the file to open, so you can follow along on screen. Suggested
pacing: ~4 minutes per flow.

### Flow 1 — "the onboarding cliff"

- **Open:** [`src/flows/1-before-relayer.ts`](src/flows/1-before-relayer.ts)
- **Say:** this is a normal ERC-20 transfer. The user signs a whole transaction:
  nonce, gas price, fee. On Arc the fee is USDC.
- **Click:** *Send 1 USDC* on tab 1.
- **Point at:** the balance table. The user's row drops by **more than 1 USDC** —
  the transfer *plus* the gas. Then the killer line: a brand-new user who was
  airdropped exactly 1 USDC **cannot move it**.

### Flow 2 — "someone else submits"

- **Open:** [`src/flows/2-after-relayer.ts`](src/flows/2-after-relayer.ts), then
  [`server/relayer.ts`](server/relayer.ts)
- **Say:** USDC itself supports EIP-3009. The user signs an *authorization*, not
  a transaction — no nonce, no gas, no RPC call. Anyone may submit it.
- **Point at:** the EIP-712 domain in the flow file. `name: "USDC"`,
  `version: "2"`, `chainId: 5042002`, `verifyingContract` = the USDC address.
  Get one byte wrong and the contract rejects the signature.
- **Point at:** the random `bytes32` nonce. It is a one-shot ticket id, *not* an
  account nonce — authorizations can be used out of order, and only once.
- **Click:** *Send 1 USDC* on tab 2.
- **Point at:** the relayer's row going down while the user's row drops by
  exactly 1.000000. Then the big badge: **GAS PAID BY: RELAYER**.
- **Say:** the limit — this only works for USDC transfers, because EIP-3009 is a
  feature *of the token*. You cannot relay a Uniswap swap this way.

### Flow 3 — "account abstraction is not gasless"

- **Open:** [`src/flows/3-before-paymaster.ts`](src/flows/3-before-paymaster.ts),
  then [`server/bundler.ts`](server/bundler.ts)
- **Say:** now the generic version. The user's EOA becomes a smart account with
  an EIP-7702 authorization, and sends a real UserOperation through EntryPoint
  v0.7. A bundler broadcasts it.
- **Point at:** [`server/bundler.ts`](server/bundler.ts) — about 40 lines. Arc
  publishes no public testnet bundler URL, so we call `EntryPoint.handleOps`
  ourselves. The comment at the top lists everything a real bundler adds.
- **Click:** *Send 1 USDC* on tab 3.
- **Point at:** the user's balance *still* going down, and the new row —
  **EntryPoint deposit**. EntryPoint pulled a prefund out of the account.
  ERC-4337 by itself just moves the bill around; it does not remove it.

### Flow 4 — "the one-field diff"

- **Open:** [`src/flows/4-after-paymaster.ts`](src/flows/4-after-paymaster.ts)
  side by side with flow 3, then
  [`contracts/src/DemoPaymaster.sol`](contracts/src/DemoPaymaster.sol)
- **Say:** same op, same bundler, same EntryPoint. One difference.
- **Point at:** `buildTransferUserOp(AMOUNT_USDC, PAYMASTER_ADDRESS)` versus
  `buildTransferUserOp(AMOUNT_USDC)`. That fills `paymasterAndData`, so
  EntryPoint asks the paymaster to pay instead of the account.
- **Click:** *Send 1 USDC* on tab 4.
- **Point at:** the user's row down by exactly **1.000000**, the paymaster's
  **EntryPoint deposit** row down by the gas. Badge: **GAS PAID BY: PAYMASTER**.
- **Open** `DemoPaymaster.sol` and read `validatePaymasterUserOp`: it returns
  success for everybody. Say out loud that this is why it is a demo contract —
  a real one needs a backend signature, an allowlist, or a spend cap, or anyone
  can drain the deposit.

### Optional closer — make it fail on purpose

Set `VITE_RECEIVER_ADDRESS=0x70997970C51812dc3A010C7d01b50e0d17dc79C8` (Arc
keeps that address blocklisted on testnet), restart, and run flow 2. The relayer
simulates first, catches the revert, and shows the explanation from
[`src/lib/errors.ts`](src/lib/errors.ts) — without spending gas. Then say: a
relayer that skips simulation pays for every revert.

### Summary slide

| | Relayer (EIP-3009) | Paymaster (ERC-4337) |
|---|---|---|
| Works for | USDC transfers only | any call |
| Needs | nothing deployed | EntryPoint + paymaster + bundler |
| User account | plain EOA | smart account (7702 or 4337) |
| Gas budget lives in | the relayer's EOA balance | the paymaster's EntryPoint deposit |
| Complexity | one endpoint | a contract, a deposit, a bundler |

**Pick the relayer when all you need is token transfers. Pick the paymaster when
you need to sponsor arbitrary actions.**

---

## Folder map

```
arc-gasless-demo/
  src/config/arc.ts            every address, decimal and fee rule — one file
  src/config/abis.ts           the few ABI fragments this demo calls
  src/flows/
    1-before-relayer.ts        user signs a tx and pays            (~50 lines)
    2-after-relayer.ts         EIP-3009: relayer pays              (~65 lines)
    3-before-paymaster.ts      ERC-4337: account pays              (~60 lines)
    4-after-paymaster.ts       ERC-4337: paymaster pays            (~60 lines)
  src/lib/
    clients.ts                 viem clients + the user's demo wallet
    balances.ts                balance reads + the 6-vs-18 decimal explainer
    gas.ts                     Arc's 20 Gwei floor
    userop.ts                  ERC-4337 v0.7 packing, shared by flows 3 & 4
    errors.ts                  cryptic failures -> one clear sentence
    api.ts                     two fetch calls to the backend
  src/components/              FlowCard, BalanceTable, StepProgress
  server/
    relayer.ts                 POST /api/relay-3009 — EIP-3009 submitter
    bundler.ts                 POST /api/bundle — handleOps, our own bundler
    wallets.ts                 server-only keys, and why they are server-only
  scripts/
    preflight.ts               read-only pre-talk checks (no funds needed)
    test-flows.ts              runs all four flows headlessly
    new-wallets.ts             generates the demo wallets
    check-wallets.ts           balances, deposits and 7702 code per wallet
    deploy-contracts.ts        Foundry-free deploy (solc-js + viem)
    fund-paymaster.ts          Foundry-free deposit top-up
  contracts/
    src/DemoPaymaster.sol      sponsors any op (demo!), holds the deposit
    src/Demo7702Account.sol    the EIP-7702 delegate: turns an EOA into an account
    src/AccountAbstraction.sol the ERC-4337 v0.7 types, vendored, zero deps
    script/Deploy.s.sol        deploy both + fund the paymaster
    script/FundPaymaster.s.sol top up the deposit
```

---

## Two design decisions worth explaining on stage

**Why EIP-7702 instead of SimpleAccount.** Arc's docs confirm EIP-7702 set-code
transactions work and that paymasters accept UserOperations from 7702-delegated
accounts, and Arc's contract-address reference lists no deployed
`SimpleAccountFactory`. With 7702 there is no factory, no `initCode` and no
counterfactual address: **the smart account address *is* the user's EOA**, so the
balance table shows the same wallet in all four flows. The authorization even
rides along inside the bundler's transaction, so the user pays nothing to become
a smart account. See [`contracts/src/Demo7702Account.sol`](contracts/src/Demo7702Account.sol).

**Why we wrote our own bundler.** Arc's paymaster guide points at Pimlico and
publishes no public Arc-testnet bundler URL. Depending on a third-party service
during a live talk is a risk, and a bundler's core job is 15 lines: submit
someone else's UserOperation to `EntryPoint.handleOps` and take the refund. See
[`server/bundler.ts`](server/bundler.ts), whose header comment lists everything a
production bundler adds (mempool, gas estimation, validation tracing, bundling,
reputation, resubmission).

---

## Two gotchas this demo hit for real (good talk material)

Both of these were found by running the flows on Arc testnet, not by reading
specs. They are the kind of thing worth showing an audience, because both
produce a **green checkmark while being broken**.

### 1. Delegating with EIP-7702 broke the EIP-3009 flow

Run flow 3 or 4 once, then go back to flow 2 and it fails with
`FiatTokenV2: invalid signature` — even though the signature is correct and the
domain is right.

**Why:** EIP-7702 gives the EOA *code*. USDC's FiatToken verifies EIP-3009
signatures with OpenZeppelin's `SignatureChecker`, which checks
`address.code.length` first: no code means `ecrecover`, code means "ask the
account yourself" via **ERC-1271 `isValidSignature`". A delegate that does not
implement ERC-1271 therefore cannot sign for USDC at all.

**The fix** is the `isValidSignature` function in
[`contracts/src/Demo7702Account.sol`](contracts/src/Demo7702Account.sol).
The lesson for the audience: **the moment you delegate, you stop being an EOA
and inherit a contract's duties.** You can show the cost too — flow 2's gas goes
from ~91,700 (ecrecover) to ~96,800 (an ERC-1271 call) once delegated.

`npm run preflight` now asserts this, so it cannot regress silently.

### 2. `handleOps` succeeds even when the user's call reverts

Point a paymaster flow at the blocklisted address and the transaction is
**mined successfully** — the paymaster is charged, the UI goes green, and no
USDC moves.

**Why:** ERC-4337 separates "was the op paid for" from "did the op do anything".
EntryPoint catches the inner revert, charges for the gas anyway, and records the
outcome in a `UserOperationEvent` with `success: false`. A bundler that only
checks `receipt.status` reports failures as successes.

**The fix** is in [`server/bundler.ts`](server/bundler.ts): parse
`UserOperationEvent` for `success` and `actualGasCost`, decode
`UserOperationRevertReason`, and have flows 3 and 4 throw when `success` is
false. Note `actualGasCost` is also the honest number for "who paid" — it is
what EntryPoint charged, not what the bundler's transaction happened to cost.

The revert data arrives **nested** — our account's `ExecuteFailed(bytes)`
wrapping USDC's `Error(string)` — so `decodeRevertReason` unwraps until it
reaches the human-readable `"Blocked address"`.

---

## Security notes (say these out loud)

- `VITE_USER_PRIVATE_KEY` is **in the browser bundle**. That is acceptable only
  because it is a throwaway testnet wallet. Vite inlines every `VITE_*`
  variable into shipped JavaScript.
- The relayer and bundler keys have **no** `VITE_` prefix, so Vite refuses to
  expose them. That is the separation enforced by tooling rather than memory.
  In production they belong in a KMS/HSM, not in `.env` either.
- `DemoPaymaster.validatePaymasterUserOp` sponsors **everyone**. Deploy it as-is
  and your deposit is a public faucet.
- A relayer is a **free-for-all gas sink** unless you rate-limit, require auth,
  and simulate before submitting.

---

## Troubleshooting

| Symptom | Cause |
|---|---|
| Transaction never confirms, no error | `maxFeePerGas` under 20 Gwei. Arc's mempool drops it silently. |
| `insufficient funds` | Gas is USDC on Arc. Top up at the faucet. |
| `AA21 didn't pay prefund` | Flow 3 with an empty user wallet, or flow 4 with no paymaster attached. |
| `AA31 paymaster deposit too low` | `npm run paymaster:fund -- 5` |
| `AA23/AA24 signature error` | The EIP-7702 delegation did not apply, or `VITE_DEMO_ACCOUNT_ADDRESS` is wrong. |
| `AA10/AA20 sender not deployed` | The authorization's nonce no longer matches the EOA nonce. Just run the flow again. |
| EIP-3009 reverts with an invalid signature | The EIP-712 domain drifted. It must be `name: "USDC"`, `version: "2"`, chainId `5042002`, `verifyingContract` = USDC. |
| Transfer reverts but gas was still spent | A blocklisted address was involved. Arc enforces the blocklist at runtime. |
| `FiatTokenV2: invalid signature` on flow 2, after flow 3 or 4 worked | The user's EOA is 7702-delegated, so USDC wants ERC-1271. The delegate must implement `isValidSignature` — see gotcha 1 above, and run `npm run preflight`. |
| A paymaster flow goes green but no USDC moved | `handleOps` succeeded while the inner call reverted. Read `success` from `UserOperationEvent` — see gotcha 2 above. |
| Flow 1 gas varies (~49k vs ~74k) | The first transfer to a brand-new receiver writes a fresh storage slot. Later transfers to the same address are cheaper. |
