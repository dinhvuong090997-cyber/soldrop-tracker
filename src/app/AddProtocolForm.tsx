"use client";

import { useState } from "react";
import { isValidSolanaAddress } from "@/lib/solana";
import type { Check, CheckType, Protocol, Task } from "@/lib/types";

/** "manual" is the UI's name for a task with no on-chain check. */
type DraftCheckType = "manual" | CheckType;

type TaskDraft = {
  id: string;
  label: string;
  checkType: DraftCheckType;
  /** program id, mint, or a numeric threshold depending on checkType */
  value: string;
};

const CHECK_OPTIONS: { value: DraftCheckType; label: string; hint: string }[] = [
  { value: "manual", label: "Manual — I tick it myself", hint: "" },
  { value: "program_interaction", label: "Used a program", hint: "Program address" },
  { value: "token_held", label: "Holds a token", hint: "Token mint address" },
  { value: "min_sol_balance", label: "Minimum SOL balance", hint: "SOL, e.g. 0.1" },
  { value: "min_tx_count", label: "Minimum transaction count", hint: "e.g. 10" },
];

const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

const emptyTask = (): TaskDraft => ({ id: uid(), label: "", checkType: "manual", value: "" });

/**
 * Turn a validated draft into the same Protocol shape the seed uses, so custom
 * protocols resolve against a scan through the exact same path as the built-ins.
 */
function buildProtocol(name: string, blurb: string, drafts: TaskDraft[]): Protocol | string {
  const trimmedName = name.trim();
  if (!trimmedName) return "Give the protocol a name.";

  const usable = drafts.filter((d) => d.label.trim());
  if (usable.length === 0) return "Add at least one task with a label.";

  const tasks: Task[] = [];
  for (const draft of usable) {
    const label = draft.label.trim();
    let check: Check | undefined;
    switch (draft.checkType) {
      case "manual":
        check = undefined;
        break;
      case "program_interaction": {
        const programId = draft.value.trim();
        if (!isValidSolanaAddress(programId))
          return `"${label}": enter a valid program address.`;
        check = { type: "program_interaction", programId };
        break;
      }
      case "token_held": {
        const mint = draft.value.trim();
        if (!isValidSolanaAddress(mint)) return `"${label}": enter a valid token mint address.`;
        check = { type: "token_held", mint };
        break;
      }
      case "min_sol_balance": {
        const min = Number(draft.value);
        if (!Number.isFinite(min) || min <= 0)
          return `"${label}": enter a SOL amount greater than 0.`;
        check = { type: "min_sol_balance", min };
        break;
      }
      case "min_tx_count": {
        const min = Number(draft.value);
        if (!Number.isInteger(min) || min <= 0)
          return `"${label}": enter a whole transaction count greater than 0.`;
        check = { type: "min_tx_count", min };
        break;
      }
    }
    tasks.push({ id: `custom-${draft.id}`, label, ...(check ? { check } : {}) });
  }

  return {
    id: `custom-${uid()}`,
    name: trimmedName,
    blurb: blurb.trim() || "Custom protocol you added.",
    tasks,
    custom: true,
  };
}

export function AddProtocolForm({ onAdd }: { onAdd: (protocol: Protocol) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [blurb, setBlurb] = useState("");
  const [tasks, setTasks] = useState<TaskDraft[]>([emptyTask()]);
  const [error, setError] = useState("");

  function reset() {
    setName("");
    setBlurb("");
    setTasks([emptyTask()]);
    setError("");
  }

  function updateTask(id: string, patch: Partial<TaskDraft>) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  function submit() {
    const result = buildProtocol(name, blurb, tasks);
    if (typeof result === "string") {
      setError(result);
      return;
    }
    onAdd(result);
    reset();
    setOpen(false);
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-2xl border border-dashed border-white/15 bg-white/[0.02] py-4 text-sm font-medium text-neutral-400 transition hover:border-brand-purple/50 hover:text-brand-purple focus-visible:ring-2 focus-visible:ring-brand-purple/40"
      >
        + Add your own protocol
      </button>
    );
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-medium">New protocol</h3>
        <button
          onClick={() => {
            reset();
            setOpen(false);
          }}
          className="text-sm text-neutral-500 hover:text-neutral-300"
        >
          Cancel
        </button>
      </div>

      <div className="space-y-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Protocol name (e.g. MarginFi)"
          className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none placeholder:text-neutral-600 focus:border-brand-purple/60 focus-visible:ring-2 focus-visible:ring-brand-purple/30"
        />
        <input
          value={blurb}
          onChange={(e) => setBlurb(e.target.value)}
          placeholder="Short description (optional)"
          className="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none placeholder:text-neutral-600 focus:border-brand-purple/60 focus-visible:ring-2 focus-visible:ring-brand-purple/30"
        />
      </div>

      <div className="mt-5 space-y-3">
        <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">Tasks</p>
        {tasks.map((task) => {
          const option = CHECK_OPTIONS.find((o) => o.value === task.checkType)!;
          return (
            <div key={task.id} className="rounded-xl border border-white/10 bg-black/20 p-3">
              <div className="flex items-start gap-2">
                <input
                  value={task.label}
                  onChange={(e) => updateTask(task.id, { label: e.target.value })}
                  placeholder="Task label (e.g. Swap on MarginFi)"
                  className="flex-1 rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm outline-none placeholder:text-neutral-600 focus:border-brand-purple/60 focus-visible:ring-2 focus-visible:ring-brand-purple/30"
                />
                {tasks.length > 1 && (
                  <button
                    onClick={() => setTasks((prev) => prev.filter((t) => t.id !== task.id))}
                    aria-label="Remove task"
                    className="flex size-10 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition hover:bg-red-500/10 hover:text-red-400 focus-visible:ring-2 focus-visible:ring-red-400/50"
                  >
                    ✕
                  </button>
                )}
              </div>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <select
                  value={task.checkType}
                  onChange={(e) =>
                    updateTask(task.id, { checkType: e.target.value as DraftCheckType, value: "" })
                  }
                  className="rounded-md border border-white/10 bg-black/40 px-2 py-2 text-sm outline-none focus:border-brand-purple/60 focus-visible:ring-2 focus-visible:ring-brand-purple/30"
                >
                  {CHECK_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {task.checkType !== "manual" && (
                  <input
                    value={task.value}
                    onChange={(e) => updateTask(task.id, { value: e.target.value })}
                    placeholder={option.hint}
                    spellCheck={false}
                    className="flex-1 rounded-md border border-white/10 bg-black/40 px-3 py-2 font-mono text-sm outline-none placeholder:text-neutral-600 focus:border-brand-purple/60 focus-visible:ring-2 focus-visible:ring-brand-purple/30"
                  />
                )}
              </div>
            </div>
          );
        })}
        <button
          onClick={() => setTasks((prev) => [...prev, emptyTask()])}
          className="text-sm text-neutral-400 hover:text-neutral-200"
        >
          + Add task
        </button>
      </div>

      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}

      <div className="mt-5 flex justify-end">
        <button
          onClick={submit}
          className="rounded-xl bg-gradient-to-r from-brand-purple to-brand-teal px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_-8px_var(--brand-purple)] transition hover:brightness-110 focus-visible:ring-2 focus-visible:ring-brand-purple focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          Save protocol
        </button>
      </div>
    </section>
  );
}
