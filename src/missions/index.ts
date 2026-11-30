import { babTuyul } from "./bab-01-tuyul";
import { babSantet } from "./bab-02-santet";
import { babBanaspati } from "./bab-03-banaspati";
import { babGenderuwo } from "./bab-04-genderuwo";
import type { MissionDefinition, SpiritId } from "./types";

/** Kitab Primbon in chapter order. */
export const MISSIONS: readonly MissionDefinition[] = [
  babTuyul,
  babSantet,
  babBanaspati,
  babGenderuwo,
];

export function getMission(id: string): MissionDefinition | undefined {
  return MISSIONS.find((m) => m.id === id);
}

export function nextMission(id: SpiritId): MissionDefinition | undefined {
  const index = MISSIONS.findIndex((m) => m.id === id);
  return index >= 0 ? MISSIONS[index + 1] : undefined;
}
