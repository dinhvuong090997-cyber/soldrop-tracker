export type CheckType =
  | "program_interaction"
  | "token_held"
  | "min_sol_balance"
  | "min_tx_count";

/** An on-chain condition evaluated against a WalletSnapshot. */
export type Check =
  | { type: "program_interaction"; programId: string }
  | { type: "token_held"; mint: string }
  | { type: "min_sol_balance"; min: number }
  | { type: "min_tx_count"; min: number };

export type Task = {
  id: string;
  label: string;
  /** on-chain tasks are auto-verified; manual tasks are ticked by the user */
  check?: Check;
};

export type Protocol = {
  id: string;
  name: string;
  blurb: string;
  /** ISO date; surfaced as a deadline reminder when present */
  deadline?: string;
  tasks: Task[];
  /** true for protocols the user added from the UI (stored in their browser) */
  custom?: boolean;
};

/** One RPC scan of a wallet. Every check resolves against this, so we scan once. */
export type WalletSnapshot = {
  address: string;
  solBalance: number;
  txCount: number;
  /** program IDs touched across the scanned transactions, incl. inner instructions */
  programsTouched: string[];
  /** mints the wallet holds a non-zero balance of */
  mintsHeld: string[];
  scannedTxs: number;
  scannedAt: string;
};

export type TaskStatus = {
  taskId: string;
  done: boolean;
  /** how we know: verified on-chain, or the user ticked it */
  source: "onchain" | "manual";
  detail?: string;
};
