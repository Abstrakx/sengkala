// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// State hint ladder Socratic per Suspect_File (kunci: path) dalam satu sesi.
// Murni (tanpa React, tanpa I/O) agar mudah diuji dengan unit dan property test.

import type { HintLevel } from './types';

/** Level tertinggi yang sudah ditampilkan (0 = belum ada hint). */
export type ShownLevel = 0 | HintLevel;

export interface HintLadderState {
  /** Level tertinggi yang sudah DITAMPILKAN per path. Path tanpa entri = 0. */
  readonly shown: Readonly<Record<string, ShownLevel>>;
  /** Level yang sedang diminta (request berjalan) per path; ada = belum tampil. */
  readonly pending: Readonly<Record<string, HintLevel>>;
}

export type HintLadderAction =
  | { type: 'request'; path: string; level: HintLevel }
  | { type: 'displayed'; path: string; level: HintLevel }
  | { type: 'failed'; path: string }
  | { type: 'reset'; path?: string };

export const MAX_HINT_LEVEL: HintLevel = 3;

export function createHintLadderState(): HintLadderState {
  return { shown: {}, pending: {} };
}

/** Level tertinggi yang sudah tampil untuk path (0 jika belum ada). */
export function getShownLevel(state: HintLadderState, path: string): ShownLevel {
  return Object.hasOwn(state.shown, path) ? state.shown[path] : 0;
}

function getPending(state: HintLadderState, path: string): HintLevel | undefined {
  return Object.hasOwn(state.pending, path) ? state.pending[path] : undefined;
}

/**
 * Level efektif yang harus diminta ke Mentor_API (Requirement 7.6).
 * Permintaan level N > 1 sebelum level N-1 tampil diturunkan ke level terendah
 * yang belum tampil (shown + 1), sehingga N-1 selalu diminta lebih dulu.
 * Permintaan ulang level yang sudah tampil dikembalikan apa adanya.
 */
export function resolveRequestLevel(
  state: HintLadderState,
  path: string,
  requested: HintLevel,
): HintLevel {
  const nextUnshown = (getShownLevel(state, path) + 1) as HintLevel;
  return requested > nextUnshown ? nextUnshown : requested;
}

/**
 * Kontrol "next hint" aktif hanya setelah hint saat ini tampil (Requirement 7.7):
 * minimal level 1 sudah tampil, tidak ada request berjalan, dan belum level 3.
 */
export function isNextHintEnabled(state: HintLadderState, path: string): boolean {
  const shown = getShownLevel(state, path);
  return shown >= 1 && shown < MAX_HINT_LEVEL && getPending(state, path) === undefined;
}

/** Level yang akan diminta kontrol "next hint", atau null bila nonaktif. */
export function getNextHintLevel(state: HintLadderState, path: string): HintLevel | null {
  return isNextHintEnabled(state, path) ? ((getShownLevel(state, path) + 1) as HintLevel) : null;
}

/** Kontrol hint level 1 aktif bila belum ada hint tampil dan tidak ada request berjalan. */
export function isFirstHintEnabled(state: HintLadderState, path: string): boolean {
  return getShownLevel(state, path) === 0 && getPending(state, path) === undefined;
}

function withoutKey<T>(rec: Readonly<Record<string, T>>, key: string): Record<string, T> {
  const next: Record<string, T> = {};
  for (const k of Object.keys(rec)) if (k !== key) next[k] = rec[k];
  return next;
}

/**
 * Reducer murni. `request` mencatat level efektif (setelah resolveRequestLevel) sebagai
 * pending; `displayed` hanya menaikkan level tertinggi bila berurutan, sehingga
 * level tidak pernah dilompati. Request saat masih ada pending untuk path yang sama diabaikan.
 */
export function hintLadderReducer(
  state: HintLadderState,
  action: HintLadderAction,
): HintLadderState {
  switch (action.type) {
    case 'request': {
      if (getPending(state, action.path) !== undefined) return state;
      const level = resolveRequestLevel(state, action.path, action.level);
      return { ...state, pending: { ...state.pending, [action.path]: level } };
    }
    case 'displayed': {
      const shown = getShownLevel(state, action.path);
      const pending = withoutKey(state.pending, action.path);
      // Hanya level berikutnya (shown + 1) yang menaikkan kemajuan; sisanya tidak mengubah shown.
      const advanced = action.level === shown + 1;
      return {
        shown: advanced ? { ...state.shown, [action.path]: action.level } : state.shown,
        pending,
      };
    }
    case 'failed':
      return { ...state, pending: withoutKey(state.pending, action.path) };
    case 'reset':
      if (action.path === undefined) return createHintLadderState();
      return {
        shown: withoutKey(state.shown, action.path),
        pending: withoutKey(state.pending, action.path),
      };
  }
}
