// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// State submission Summon_UI sebagai reducer murni (tanpa React, tanpa I/O) agar bisa diuji
// dengan property test. Invarian utama (Requirement 9.4): `input` tidak pernah diubah oleh
// transisi ke Empty/Error; hanya aksi `edit` yang menulis `input`.

import type { EmptyReason, ViewErrorKind } from "./copy";
import { parseInput } from "./parseInput";
import type { SummonErrorResponse, SummonSuccessResponse } from "./types";

export type LoadingStep = "fetching-tree" | "filtering" | "scoring";

/** Permintaan ke /api/summon: teks pelajar atau id Demo_Preset. */
export type SubmissionRequest =
  | { kind: "input"; input: string }
  | { kind: "preset"; presetId: string };

export type SubmissionPhase =
  | { name: "idle" }
  | { name: "loading"; step: LoadingStep; request: SubmissionRequest }
  | { name: "empty"; reason: EmptyReason }
  | { name: "error"; kind: ViewErrorKind; resetAt?: string }
  | { name: "results"; response: SummonSuccessResponse };

export interface SubmissionState {
  /** Isi kolom input; dipertahankan apa adanya setelah Empty/Error. */
  input: string;
  phase: SubmissionPhase;
  /** Naik setiap permintaan baru; respons dengan seq lama diabaikan. */
  seq: number;
  lastRequest: SubmissionRequest | null;
}

/** Hasil panggilan jaringan, sudah dinormalisasi oleh klien. */
export type SummonOutcome =
  | { type: "success"; response: SummonSuccessResponse }
  | { type: "error"; error: SummonErrorResponse }
  | { type: "unreadable" };

export type SubmissionAction =
  | { type: "edit"; input: string }
  | { type: "submit" }
  | { type: "selectPreset"; presetId: string }
  | { type: "retry" }
  | { type: "advance" }
  | { type: "resolved"; seq: number; outcome: SummonOutcome };

export function createSubmissionState(input = ""): SubmissionState {
  return { input, phase: { name: "idle" }, seq: 0, lastRequest: null };
}

/**
 * Validasi instan di klien memakai `parseInput` (Requirement 1.4 sampai 1.6).
 * Mengembalikan langkah loading awal bila lolos, atau fase Empty/Error bila ditolak.
 * Validasi server tetap otoritatif; ini hanya kemudahan UX.
 */
export function validateInput(
  input: string,
): { ok: true; step: LoadingStep } | { ok: false; phase: SubmissionPhase } {
  const parsed = parseInput(input);
  switch (parsed.kind) {
    case "repo-url":
    case "file-url":
      return { ok: true, step: "fetching-tree" };
    case "raw-snippet":
      return { ok: true, step: "scoring" };
    case "invalid":
      if (parsed.reason === "empty") return { ok: false, phase: { name: "empty", reason: "empty-input" } };
      if (parsed.reason === "oversized") return { ok: false, phase: { name: "error", kind: "oversized-input" } };
      return { ok: false, phase: { name: "error", kind: "invalid-url" } };
  }
}

function start(state: SubmissionState, request: SubmissionRequest): SubmissionState {
  if (request.kind === "preset") {
    // Preset berjalan lokal di server tanpa jaringan: lewati langkah fetch.
    return {
      ...state,
      seq: state.seq + 1,
      lastRequest: request,
      phase: { name: "loading", step: "filtering", request },
    };
  }
  const check = validateInput(request.input);
  if (!check.ok) return { ...state, lastRequest: request, phase: check.phase };
  return {
    ...state,
    seq: state.seq + 1,
    lastRequest: request,
    phase: { name: "loading", step: check.step, request },
  };
}

function nextStep(step: LoadingStep): LoadingStep {
  return step === "fetching-tree" ? "filtering" : "scoring";
}

function applyOutcome(outcome: SummonOutcome): SubmissionPhase {
  if (outcome.type === "unreadable") return { name: "error", kind: "parse-failure" };
  if (outcome.type === "success") {
    // Respons sukses tanpa suspect diperlakukan sebagai Empty (tidak ada kutukan).
    return outcome.response.suspects.length === 0
      ? { name: "empty", reason: "no-curses-found" }
      : { name: "results", response: outcome.response };
  }
  const { error, resetAt } = outcome.error;
  if (error === "no-candidates" || error === "no-curses-found") return { name: "empty", reason: error };
  return resetAt !== undefined ? { name: "error", kind: error, resetAt } : { name: "error", kind: error };
}

/** Reducer submission. Tidak pernah menyentuh `input` kecuali aksi `edit`. */
export function submissionReducer(state: SubmissionState, action: SubmissionAction): SubmissionState {
  switch (action.type) {
    case "edit":
      return { ...state, input: action.input };
    case "submit":
      return start(state, { kind: "input", input: state.input });
    case "selectPreset":
      return start(state, { kind: "preset", presetId: action.presetId });
    case "retry":
      return state.lastRequest ? start(state, state.lastRequest) : state;
    case "advance":
      return state.phase.name === "loading" && state.phase.step !== "scoring"
        ? { ...state, phase: { ...state.phase, step: nextStep(state.phase.step) } }
        : state;
    case "resolved":
      // Respons lama (sudah digantikan permintaan baru) diabaikan.
      if (action.seq !== state.seq || state.phase.name !== "loading") return state;
      return { ...state, phase: applyOutcome(action.outcome) };
  }
}
