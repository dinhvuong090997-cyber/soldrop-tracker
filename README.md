# SolDrop Tracker

A local-first dashboard that reads a Solana wallet's on-chain history and works out,
by itself, which protocol tasks that wallet has already completed.

Airdrop farming means juggling a dozen protocols, each with its own qualifying actions.
People track this in spreadsheets and memory, then miss the one action they needed.
SolDrop turns it into a single checklist where the on-chain half fills itself in.

**Read-only.** It takes a wallet address, never a key. It cannot sign, move, or spend anything.

## How the auto-verification works

One scan per wallet, then every task resolves locally against that snapshot:

1. Walk back through signature pages until we have 40 *successful* transactions.
   (Bot wallets can fail 39 of their last 40 — reading only the first page would leave
   us with almost nothing to go on.)
2. Fetch each transaction and collect every program ID it touched, including inner
   instructions — that is where a Jupiter route actually shows up.
3. Read SOL balance and token accounts.

A task like "Swap on Jupiter" is then just: is Jupiter's program ID in that set?

Verified against real mainnet wallets: a wallet that swaps on Jupiter reports Jupiter
and not Kamino; a wallet that lends on Kamino reports the reverse.

Off-chain tasks (follow on X, join a Discord) can't be proven from the chain, so those
stay manual checkboxes, stored in your browser.

## Running it

```bash
npm install
cp .env.example .env.local   # then add your RPC URL
npm run dev
```

### RPC

The default public endpoint (`api.mainnet-beta.solana.com`) throttles hard and Solana
documents it as unsuitable for production — a few scans will get you rate-limited.

Get a free key at [dashboard.helius.dev](https://dashboard.helius.dev) and set:

```
SOLANA_RPC_URL="https://mainnet.helius-rpc.com/?api-key=YOUR_KEY"
```

Note: free plans across most providers reject JSON-RPC *batch* requests, so this
codebase deliberately fetches transactions one at a time with bounded concurrency
rather than using `getParsedTransactions()`.

## Adding a protocol

Add an entry to `src/lib/protocols.ts`. On-chain tasks carry a `check`:

| Check | Verifies |
|---|---|
| `program_interaction` | The wallet has used a given program |
| `token_held` | The wallet holds a given mint |
| `min_sol_balance` | SOL balance is at least N |
| `min_tx_count` | The wallet has at least N transactions |

Tasks with no `check` become manual checkboxes.

## Limits

- Program detection reaches back 40 successful transactions, not the whole history.
  A protocol used long ago and never since can be missed. This under-reports a wallet;
  it never claims a task is done when it isn't.
- `min_tx_count` counts only the signatures we walked, so it is a floor.

## Stack

Next.js 16, TypeScript, Tailwind, `@solana/web3.js`.
