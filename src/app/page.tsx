"use client";

import { useEffect, useMemo, useState } from "react";
import { PROTOCOLS } from "@/lib/protocols";
import { evaluateCheck } from "@/lib/solana";
import {
  loadCustomProtocols,
  loadManualTicks,
  loadWallet,
  saveCustomProtocols,
  saveManualTicks,
  saveWallet,
} from "@/lib/storage";
import type { ManualTicks } from "@/lib/storage";
import type { Protocol, WalletSnapshot } from "@/lib/types";
import { AddProtocolForm } from "./AddProtocolForm";

type ScanState =
  | { status: "idle" }
  | { status: "scanning" }
  | { status: "done"; snapshot: WalletSnapshot }
  | { status: "error"; message: string };

export default function Home() {
  const [address, setAddress] = useState("");
  const [manual, setManual] = useState<ManualTicks>({});
  const [custom, setCustom] = useState<Protocol[]>([]);
  const [scan, setScan] = useState<ScanState>({ status: "idle" });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setAddress(loadWallet());
    setManual(loadManualTicks());
    setCustom(loadCustomProtocols());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveManualTicks(manual);
  }, [manual, hydrated]);

  useEffect(() => {
    if (hydrated) saveCustomProtocols(custom);
  }, [custom, hydrated]);

  const allProtocols = useMemo(() => [...PROTOCOLS, ...custom], [custom]);

  function addProtocol(protocol: Protocol) {
    setCustom((prev) => [...prev, protocol]);
  }

  function removeProtocol(protocol: Protocol) {
    setCustom((prev) => prev.filter((p) => p.id !== protocol.id));
    // Drop any manual ticks belonging to the removed protocol's tasks.
    setManual((prev) => {
      const next = { ...prev };
      for (const task of protocol.tasks) delete next[task.id];
      return next;
    });
  }

  const snapshot = scan.status === "done" ? scan.snapshot : null;

  // On-chain tasks resolve against the snapshot; manual ones against local ticks.
  const results = useMemo(() => {
    return allProtocols.map((protocol) => {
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
  }, [allProtocols, manual, snapshot]);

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

  const overallPct = totalTasks ? (totalDone / totalTasks) * 100 : 0;

  return (
    <main className="min-h-screen text-neutral-100">
      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-6 sm:py-14">
        <header className="mb-8 sm:mb-10">
          <div className="flex items-center gap-3">
            <span
              aria-hidden
              className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-brand-purple to-brand-teal text-xl font-bold text-white shadow-[0_0_28px_-6px_var(--brand-purple)]"
            >
              ◎
            </span>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              <span className="brand-gradient-text">SolDrop</span> Tracker
            </h1>
          </div>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-neutral-400">
            Paste a Solana wallet — on-chain tasks verify themselves against the chain, the rest
            you tick yourself.
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-brand-teal/30 bg-brand-teal/10 px-3 py-1 text-xs font-medium text-brand-teal">
            <span aria-hidden className="size-1.5 rounded-full bg-brand-teal" />
            Read-only · no keys, no signing
          </span>
        </header>

        <section className="mb-8 rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm sm:p-5">
          <label htmlFor="wallet" className="sr-only">
            Solana wallet address
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="wallet"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleScan()}
              placeholder="Solana wallet address"
              spellCheck={false}
              autoComplete="off"
              className="flex-1 rounded-xl border border-white/10 bg-black/40 px-4 py-3 font-mono text-sm outline-none transition placeholder:text-neutral-600 focus:border-brand-purple/60 focus-visible:ring-2 focus-visible:ring-brand-purple/40"
            />
            <button
              onClick={handleScan}
              disabled={scan.status === "scanning" || !address.trim()}
              className="rounded-xl bg-gradient-to-r from-brand-purple to-brand-teal px-6 py-3 text-sm font-semibold text-white shadow-[0_0_24px_-8px_var(--brand-purple)] transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-brand-purple focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:cursor-not-allowed disabled:opacity-40"
            >
              {scan.status === "scanning" ? "Scanning…" : "Scan wallet"}
            </button>
          </div>

          {scan.status === "error" && (
            <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {scan.message}
            </p>
          )}

          {snapshot && (
            <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="SOL" value={snapshot.solBalance.toFixed(3)} accent="text-brand-teal" />
              <Stat label="Transactions" value={`${snapshot.txCount}`} />
              <Stat
                label="Programs used"
                value={`${snapshot.programsTouched.length}`}
                accent="text-brand-purple"
              />
              <Stat label="Tokens held" value={`${snapshot.mintsHeld.length}`} />
            </dl>
          )}
        </section>

        <section className="mb-6">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-base font-semibold">Progress</h2>
            <p className="font-mono text-sm text-neutral-400">
              {totalDone}/{totalTasks} tasks
            </p>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-purple to-brand-teal transition-all duration-700"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </section>

        <div className="space-y-4">
          {results.map(({ protocol, tasks, done, total }) => {
            const complete = total > 0 && done === total;
            return (
              <article
                key={protocol.id}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition hover:border-brand-purple/30 sm:p-5"
              >
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="flex flex-wrap items-center gap-2 font-semibold">
                      {protocol.name}
                      {protocol.custom && (
                        <span className="rounded-full border border-brand-purple/30 bg-brand-purple/10 px-2 py-0.5 text-[10px] font-medium text-brand-purple">
                          custom
                        </span>
                      )}
                    </h3>
                    <p className="mt-0.5 text-sm text-neutral-500">{protocol.blurb}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`font-mono text-sm ${complete ? "text-brand-teal" : "text-neutral-400"}`}
                    >
                      {done}/{total}
                    </span>
                    {protocol.custom && (
                      <button
                        onClick={() => removeProtocol(protocol)}
                        aria-label={`Remove ${protocol.name}`}
                        title="Remove this protocol"
                        className="flex size-10 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-red-500/10 hover:text-red-400 focus-visible:ring-2 focus-visible:ring-red-400/50"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-purple to-brand-teal transition-all duration-500"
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
                          className="size-4 shrink-0 cursor-pointer accent-[#14f195]"
                        />
                      ) : (
                        <span
                          aria-hidden
                          title="Verified on-chain"
                          className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] ${
                            done
                              ? "bg-brand-teal text-black shadow-[0_0_12px_-2px_var(--brand-teal)]"
                              : "border border-white/10 bg-white/5 text-neutral-600"
                          }`}
                        >
                          {done ? "✓" : "⛓"}
                        </span>
                      )}

                      <span className={done ? "text-neutral-200" : "text-neutral-500"}>
                        {task.label}
                      </span>

                      {source === "onchain" && (
                        <span className="ml-auto shrink-0 text-xs text-neutral-600">{detail}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}

          <AddProtocolForm onAdd={addProtocol} />
        </div>

        <footer className="mt-10 space-y-2 text-xs text-neutral-600">
          <p>⛓ = verified on-chain automatically. Checkboxes are yours to tick, and stay in this browser.</p>
          {snapshot && (
            <p>
              Last scan: {new Date(snapshot.scannedAt).toLocaleString()} · walked{" "}
              {snapshot.scannedTxs} transactions
            </p>
          )}
          <p className="border-t border-white/5 pt-3">
            Built by{" "}
            <a
              href="https://github.com/dinhvuong090997-cyber"
              target="_blank"
              rel="noopener noreferrer"
              className="brand-gradient-text font-semibold hover:brightness-125 focus-visible:rounded focus-visible:ring-2 focus-visible:ring-brand-purple/50"
            >
              fiaboo
            </a>
          </p>
        </footer>
      </div>
    </main>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-xl border border-white/5 bg-white/[0.03] px-3 py-2.5">
      <dt className="text-xs text-neutral-500">{label}</dt>
      <dd className={`mt-0.5 font-mono text-lg font-medium ${accent ?? "text-neutral-100"}`}>
        {value}
      </dd>
    </div>
  );
}
