import { Connection, PublicKey } from "@solana/web3.js";
import type { Check, WalletSnapshot } from "./types";

const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

export const DEFAULT_RPC =
  process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";

/** How many *successful* transactions we want to inspect for program interactions. */
const TARGET_SUCCESSFUL_TXS = 40;
/** Signatures pulled per page while hunting for those successful transactions. */
const SIGNATURE_PAGE = 100;
/** Cap on pages, so a wallet that only ever failed cannot make us walk forever. */
const MAX_SIGNATURE_PAGES = 5;
/** Transactions fetched in parallel. Kept low to stay inside free-tier rate limits. */
const CONCURRENCY = 5;

const isRateLimit = (e: unknown) =>
  /429|rate|limit|too many/i.test(e instanceof Error ? e.message : String(e));

/**
 * The free public RPC throttles bursts, and a full scan is inherently bursty.
 * Back off and retry rather than failing a scan the endpoint would happily serve
 * a second later.
 */
async function withRetry<T>(fn: () => Promise<T>, attempts = 4): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (!isRateLimit(error) || i === attempts - 1) throw error;
      await new Promise((r) => setTimeout(r, 600 * 2 ** i));
    }
  }
  throw lastError;
}

/**
 * Walk back through signature pages until we have enough *successful* transactions
 * to inspect. Bot and arb wallets can have 39 of their last 40 transactions fail —
 * only reading the first page would leave us with a single usable transaction and
 * almost no idea which protocols the wallet has actually used.
 */
async function collectSignatures(conn: Connection, pk: PublicKey) {
  const signatures: Awaited<ReturnType<Connection["getSignaturesForAddress"]>> = [];
  const succeeded: string[] = [];
  let before: string | undefined;

  for (let page = 0; page < MAX_SIGNATURE_PAGES; page++) {
    const batch = await withRetry(() =>
      conn.getSignaturesForAddress(pk, { limit: SIGNATURE_PAGE, before }),
    );
    if (batch.length === 0) break;

    signatures.push(...batch);
    for (const s of batch) {
      if (!s.err && succeeded.length < TARGET_SUCCESSFUL_TXS) succeeded.push(s.signature);
    }

    if (succeeded.length >= TARGET_SUCCESSFUL_TXS) break;
    before = batch[batch.length - 1].signature;
  }

  return { signatures, succeeded };
}

/**
 * One pass over a wallet: balance, history depth, every program it has touched,
 * and every mint it holds. All checks resolve against this snapshot, so a full
 * dashboard refresh costs one scan rather than one RPC call per task.
 */
export async function scanWallet(
  address: string,
  rpcUrl: string = DEFAULT_RPC,
): Promise<WalletSnapshot> {
  const conn = new Connection(rpcUrl, "confirmed");
  const pk = new PublicKey(address);

  // Sequential rather than Promise.all: the free RPC throttles on burst, not volume.
  const lamports = await withRetry(() => conn.getBalance(pk));
  const { signatures, succeeded } = await collectSignatures(conn, pk);
  const tokenAccounts = await withRetry(() =>
    conn.getParsedTokenAccountsByOwner(pk, { programId: TOKEN_PROGRAM_ID }),
  );
  // Token-2022 is optional: an RPC that does not index it should not fail the scan.
  const token2022Accounts = await withRetry(() =>
    conn.getParsedTokenAccountsByOwner(pk, { programId: TOKEN_2022_PROGRAM_ID }),
  ).catch(() => ({ value: [] as never[] }));

  const programsTouched = new Set<string>();

  // One HTTP request per transaction, a few in flight at a time. web3.js's plural
  // getParsedTransactions() would be fewer round-trips, but it bundles them into a
  // JSON-RPC batch, which Helius (and most providers) gate behind a paid plan.
  for (let i = 0; i < succeeded.length; i += CONCURRENCY) {
    const window = succeeded.slice(i, i + CONCURRENCY);
    const txs = await Promise.all(
      window.map((sig) =>
        withRetry(() =>
          conn.getParsedTransaction(sig, { maxSupportedTransactionVersion: 0 }),
        ),
      ),
    );
    for (const tx of txs) {
      if (!tx) continue;
      const outer = tx.transaction.message.instructions;
      const inner = (tx.meta?.innerInstructions ?? []).flatMap((i) => i.instructions);
      for (const ix of [...outer, ...inner]) {
        programsTouched.add(ix.programId.toBase58());
      }
    }
  }

  const mintsHeld = new Set<string>();
  for (const { account } of [...tokenAccounts.value, ...token2022Accounts.value]) {
    const info = account.data.parsed.info;
    if (Number(info.tokenAmount.amount) > 0) mintsHeld.add(info.mint);
  }

  return {
    address,
    solBalance: lamports / 1e9,
    txCount: signatures.length,
    programsTouched: [...programsTouched],
    mintsHeld: [...mintsHeld],
    scannedTxs: succeeded.length,
    scannedAt: new Date().toISOString(),
  };
}

/**
 * `txCount` counts only the signatures we walked, so a busy wallet may have more
 * history than we saw. That only ever under-reports a wallet, never over-reports it.
 */
export function evaluateCheck(
  check: Check,
  snap: WalletSnapshot,
): { done: boolean; detail: string } {
  switch (check.type) {
    case "program_interaction": {
      const done = snap.programsTouched.includes(check.programId);
      return {
        done,
        detail: done
          ? `Found in the last ${snap.scannedTxs} transactions`
          : `Not seen in the last ${snap.scannedTxs} transactions`,
      };
    }
    case "token_held": {
      const done = snap.mintsHeld.includes(check.mint);
      return { done, detail: done ? "Token held" : "Token not in wallet" };
    }
    case "min_sol_balance": {
      const done = snap.solBalance >= check.min;
      return { done, detail: `${snap.solBalance.toFixed(3)} SOL (need ${check.min})` };
    }
    case "min_tx_count": {
      const done = snap.txCount >= check.min;
      // We stop walking once we have enough successful txs, so the count is a floor.
      const suffix = snap.txCount >= SIGNATURE_PAGE ? "+" : "";
      return { done, detail: `${snap.txCount}${suffix} txs (need ${check.min})` };
    }
  }
}

export function isValidSolanaAddress(address: string): boolean {
  try {
    new PublicKey(address);
    return true;
  } catch {
    return false;
  }
}
