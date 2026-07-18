import type { Protocol } from "./types";

const WALLET_KEY = "soldrop.wallet";
const MANUAL_KEY = "soldrop.manual";
const CUSTOM_KEY = "soldrop.custom";

/** taskId -> ticked. Only manual tasks live here; on-chain ones are derived from a scan. */
export type ManualTicks = Record<string, boolean>;

function canUseStorage(): boolean {
  return typeof window !== "undefined";
}

export function loadWallet(): string {
  if (!canUseStorage()) return "";
  return window.localStorage.getItem(WALLET_KEY) ?? "";
}

export function saveWallet(address: string): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(WALLET_KEY, address);
}

export function loadManualTicks(): ManualTicks {
  if (!canUseStorage()) return {};
  const raw = window.localStorage.getItem(MANUAL_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as ManualTicks;
    }
  } catch {
    // Corrupt entry — drop it rather than wedging the dashboard on every load.
  }
  return {};
}

export function saveManualTicks(ticks: ManualTicks): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(MANUAL_KEY, JSON.stringify(ticks));
}

/**
 * Protocols the user added from the UI. They live only in this browser and resolve
 * against a scan exactly like the built-in seed. A malformed entry is dropped rather
 * than allowed to wedge the dashboard on load.
 */
export function loadCustomProtocols(): Protocol[] {
  if (!canUseStorage()) return [];
  const raw = window.localStorage.getItem(CUSTOM_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as Protocol[];
  } catch {
    // Corrupt entry — drop it rather than wedging the dashboard on every load.
  }
  return [];
}

export function saveCustomProtocols(protocols: Protocol[]): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(CUSTOM_KEY, JSON.stringify(protocols));
}
