"use client";

import { useEffect, useMemo, useState } from "react";
import { PROTOCOLS } from "@/lib/protocols";
import { evaluateCheck } from "@/lib/solana";
import { loadManualTicks, loadWallet, saveManualTicks, saveWallet } from "@/lib/storage";
import type { ManualTicks } from "@/lib/storage";
import type { WalletSnapshot } from "@/lib/types";

type ScanState =
  | { status: "idle" }
  | { status: "scanning" }
  | { status: "done"; snapshot: WalletSnapshot }
  | { status: "error"; message: string };

export default function Home() {
  const [address, setAddress] = useState("");
  const [manual, setManual] = useState<ManualTicks>({});
  const [scan, setScan] = useState<ScanState>({ status: "idle" });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setAddress(loadWallet());
    setManual(loadManualTicks());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveManualTicks(manual);
  }, [manual, hydrated]);

  const snapshot = scan.status === "done" ? scan.snapshot : null;

  // On-chain tasks resolve against the snapshot; manual ones against local ticks.
  const results = useMemo(() => {
    return PROTOCOLS.map((protocol) => {
      const tasks = protocol.tasks.map((task) => {
        if (!task.check) {
          return { task, done: Boolean(manual[task.id]), source: "manual" as const, detail: "" };
        }
        if (!snapshot) {
          return {
            task,
            done: false,
            source: "onchain" as const,
            detail: "Scan a wallet to check",
          };
        }
        const { done, detail } = evaluateCheck(task.check, snapshot);
        return { task, done, source: "onchain" as const, detail };
      });
      return {
        protocol,
        tasks,
        done: tasks.filter((t) => t.done).length,
        total: tasks.length,
      };
    });
  }, [manual, snapshot]);

  const totalDone = results.reduce((sum, r) => sum + r.done, 0);
  const totalTasks = results.reduce((sum, r) => sum + r.total, 0);

  async function handleScan() {
    const trimmed = address.trim();
    if (!trimmed) return;
    saveWallet(trimmed);
    setScan({ status: "scanning" });
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setScan({ status: "error", message: data.error ?? "Scan failed." });
        return;
      }
      setScan({ status: "done", snapshot: data.snapshot });
    } catch {
      setScan({ status: "error", message: "Could not reach the scanner." });
    }
  }

  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      <div className="mx-auto max-w-3xl px-6 py-14">
        <header className="mb-10">
          <h1 className="text-3xl font-semibold tracking-tight">SolDrop Tracker</h1>
          <p className="mt-2 text-neutral-400">
            Paste a Solana wallet. On-chain tasks verify themselves against the chain — the rest
            you tick yourself. Read-only: no keys, no signing.
          </p>
        </header>

        <section className="mb-10 rounded-xl border border-neutral-800 bg-neutral-900/50 p-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleScan()}
              placeholder="Solana wallet address"
              spellCheck={false}
              className="flex-1 rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2.5 font-mono text-sm outline-none placeholder:text-neutral-600 focus:border-neutral-500"
            />
            <button
              onClick={handleScan}
              disabled={scan.status === "scanning" || !address.trim()}
              className="rounded-lg bg-neutral-100 px-5 py-2.5 text-sm font-medium text-neutral-900 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {scan.status === "scanning" ? "Scanning…" : "Scan wallet"}
            </button>
          </div>

          {scan.status === "error" && <p className="mt-3 text-sm text-red-400">{scan.message}</p>}

          {snapshot && (
            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-neutral-800 pt-5 sm:grid-cols-4">
              <Stat label="SOL" value={snapshot.solBalance.toFixed(3)} />
              <Stat label="Transactions" value={`${snapshot.txCount}`} />
              <Stat label="Programs used" value={`${snapshot.programsTouched.length}`} />
              <Stat label="Tokens held" value={`${snapshot.mintsHeld.length}`} />
            </dl>
          )}
        </section>

        <section className="mb-6 flex items-baseline justify-between">
          <h2 className="text-lg font-medium">Progress</h2>
          <p className="font-mono text-sm text-neutral-400">
            {totalDone} / {totalTasks} tasks
          </p>
        </section>

        <div className="space-y-4">
          {results.map(({ protocol, tasks, done, total }) => (
            <article
              key={protocol.id}
              className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-5"
            >
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <h3 className="font-medium">{protocol.name}</h3>
                  <p className="mt-0.5 text-sm text-neutral-500">{protocol.blurb}</p>
                </div>
                <span className="shrink-0 font-mono text-sm text-neutral-400">
                  {done}/{total}
                </span>
              </div>

              <div className="mb-4 h-1 overflow-hidden rounded-full bg-neutral-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                  style={{ width: `${total ? (done / total) * 100 : 0}%` }}
                />
              </div>

              <ul className="space-y-1.5">
                {tasks.map(({ task, done, source, detail }) => (
                  <li key={task.id} className="flex items-center gap-3 text-sm">
                    {source === "manual" ? (
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={(e) =>
                          setManual((prev) => ({ ...prev, [task.id]: e.target.checked }))
                        }
                        aria-label={task.label}
                        className="size-4 shrink-0 cursor-pointer accent-emerald-500"
                      />
                    ) : (
                      <span
                        aria-hidden
                        title="Verified on-chain"
                        className={`flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] ${
                          done
                            ? "bg-emerald-500 text-neutral-950"
                            : "bg-neutral-800 text-neutral-600"
                        }`}
                      >
                        {done ? "✓" : "⛓"}
                      </span>
                    )}

                    <span className={done ? "text-neutral-300" : "text-neutral-500"}>
                      {task.label}
                    </span>

                    {source === "onchain" && (
                      <span className="ml-auto shrink-0 text-xs text-neutral-600">{detail}</span>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <footer className="mt-10 space-y-1 text-xs text-neutral-600">
          <p>⛓ = verified on-chain automatically. Checkboxes are yours to tick, and stay in this browser.</p>
          {snapshot && (
            <p>
              Last scan: {new Date(snapshot.scannedAt).toLocaleString()} · walked{" "}
              {snapshot.scannedTxs} transactions
            </p>
          )}
        </footer>
      </div>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd className="mt-0.5 font-mono text-lg">{value}</dd>
    </div>
  );
}
