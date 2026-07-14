import { Connection, PublicKey } from "@solana/web3.js";
import type { Check, WalletSnapshot } from "./types";

const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA");
const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb");

export const DEFAULT_RPC =
  process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";

/** Public RPCs rate-limit hard, so we cap how deep we walk the history. */
const TX_SCAN_LIMIT = 40;
const BATCH_SIZE = 10;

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
  const signatures = await withRetry(() =>
    conn.getSignaturesForAddress(pk, { limit: TX_SCAN_LIMIT }),
  );
  const tokenAccounts = await withRetry(() =>
    conn.getParsedTokenAccountsByOwner(pk, { programId: TOKEN_PROGRAM_ID }),
  );
  // Token-2022 is optional: an RPC that does not index it should not fail the scan.
  const token2022Accounts = await withRetry(() =>
    conn.getParsedTokenAccountsByOwner(pk, { programId: TOKEN_2022_PROGRAM_ID }),
  ).catch(() => ({ value: [] as never[] }));

  const programsTouched = new Set<string>();
  const succeeded = signatures.filter((s) => !s.err).map((s) => s.signature);

  for (let i = 0; i < succeeded.length; i += BATCH_SIZE) {
    const batch = succeeded.slice(i, i + BATCH_SIZE);
    const txs = await withRetry(() =>
      conn.getParsedTransactions(batch, { maxSupportedTransactionVersion: 0 }),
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
 * `txCount` is capped by TX_SCAN_LIMIT, so a wallet sitting exactly at the cap may
 * have more history than we saw. That only ever under-reports, never over-reports.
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
      const suffix = snap.txCount >= TX_SCAN_LIMIT ? "+" : "";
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
