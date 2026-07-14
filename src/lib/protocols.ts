import type { Protocol } from "./types";

/**
 * Program IDs are mainnet addresses for each protocol's main program.
 * A wallet that has interacted with the program will have it in programsTouched.
 */
export const PROTOCOLS: Protocol[] = [
  {
    id: "jupiter",
    name: "Jupiter",
    blurb: "Swap aggregator — routes trades across every Solana DEX.",
    tasks: [
      {
        id: "jup-swap",
        label: "Swap at least once on Jupiter",
        check: { type: "program_interaction", programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" },
      },
      {
        id: "jup-hold",
        label: "Hold JUP token",
        check: { type: "token_held", mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN" },
      },
      { id: "jup-follow", label: "Follow @JupiterExchange on X" },
      { id: "jup-discord", label: "Join the Jupiter Discord" },
    ],
  },
  {
    id: "kamino",
    name: "Kamino",
    blurb: "Lending and automated liquidity vaults.",
    tasks: [
      {
        id: "kmno-lend",
        label: "Supply or borrow on Kamino Lend",
        check: { type: "program_interaction", programId: "KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD" },
      },
      {
        id: "kmno-hold",
        label: "Hold KMNO token",
        check: { type: "token_held", mint: "KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS" },
      },
      { id: "kmno-follow", label: "Follow @KaminoFinance on X" },
    ],
  },
  {
    id: "drift",
    name: "Drift",
    blurb: "Perpetual futures and spot margin trading.",
    tasks: [
      {
        id: "drift-trade",
        label: "Open a position on Drift",
        check: { type: "program_interaction", programId: "dRiftyHA39MWEi3m9aunc5MzRF1JYuBsbn6VPcn33UH" },
      },
      { id: "drift-follow", label: "Follow @DriftProtocol on X" },
      { id: "drift-discord", label: "Join the Drift Discord" },
    ],
  },
  {
    id: "marinade",
    name: "Marinade",
    blurb: "Liquid staking — stake SOL, keep it liquid as mSOL.",
    tasks: [
      {
        id: "mnde-stake",
        label: "Stake SOL with Marinade",
        check: { type: "program_interaction", programId: "MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD" },
      },
      {
        id: "mnde-hold-msol",
        label: "Hold mSOL",
        check: { type: "token_held", mint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So" },
      },
      { id: "mnde-follow", label: "Follow @MarinadeFinance on X" },
    ],
  },
  {
    id: "orca",
    name: "Orca",
    blurb: "Concentrated liquidity AMM (Whirlpools).",
    tasks: [
      {
        id: "orca-lp",
        label: "Provide liquidity on an Orca Whirlpool",
        check: { type: "program_interaction", programId: "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc" },
      },
      { id: "orca-follow", label: "Follow @orca_so on X" },
    ],
  },
  {
    id: "wallet-health",
    name: "Wallet baseline",
    blurb: "Signals almost every airdrop checks before anything protocol-specific.",
    tasks: [
      {
        id: "base-sol",
        label: "Hold at least 0.1 SOL",
        check: { type: "min_sol_balance", min: 0.1 },
      },
      {
        id: "base-activity",
        label: "At least 10 transactions on this wallet",
        check: { type: "min_tx_count", min: 10 },
      },
    ],
  },
];
