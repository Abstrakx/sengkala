"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { SpiritId } from "@/missions/types";

// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Progres Ruwatan disimpan di localStorage browser saja (tanpa server, tanpa akun).

const KEY = "sengkala.progress.v1";
const EVENT = "sengkala:progress";
const EMPTY = "[]";
const VALID: readonly string[] = ["tuyul", "santet", "banaspati", "genderuwo"];

function read(): string {
  try {
    return window.localStorage.getItem(KEY) ?? EMPTY;
  } catch {
    // Storage can be blocked (private mode). Fall back to an empty ledger.
    return EMPTY;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function parse(raw: string): SpiritId[] {
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    // Validate every entry: localStorage is user-editable input.
    return data.filter((v): v is SpiritId => typeof v === "string" && VALID.includes(v));
  } catch {
    return [];
  }
}

/** Mark a spirit as cleansed and notify every subscribed component. */
export function markCleansed(id: SpiritId): void {
  const current = parse(read());
  if (current.includes(id)) return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify([...current, id]));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(EVENT));
}

/** Spirits the learner has cleansed, kept in sync across components and tabs. */
export function useCleansed(): SpiritId[] {
  const raw = useSyncExternalStore(subscribe, read, () => EMPTY);
  return useMemo(() => parse(raw), [raw]);
}
