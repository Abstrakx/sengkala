// 🟢 [PLUMBING / TS HELPERS / TESTS]
// Kumpulan Mission_Fixture terkurasi untuk Ruwatan Harness (satu fixture per curse saat ini).

import type { MissionFixture } from "../types";
import { banaspatiLoginFixture } from "./banaspati";
import { genderuwoMergeFixture } from "./genderuwo";
import { santetDiscountFixture } from "./santet";
import { tuyulProfileFixture } from "./tuyul";

export { banaspatiLoginFixture, genderuwoMergeFixture, santetDiscountFixture, tuyulProfileFixture };

/** Semua fixture terkurasi, urut sesuai bab misi. */
export const missionFixtures: readonly MissionFixture[] = [
  tuyulProfileFixture,
  santetDiscountFixture,
  banaspatiLoginFixture,
  genderuwoMergeFixture,
];

/** Cari fixture berdasarkan missionId (sama dengan id misi Kitab Primbon); undefined bila tidak ada. */
export function getMissionFixture(missionId: string): MissionFixture | undefined {
  return missionFixtures.find((fixture) => fixture.missionId === missionId);
}
