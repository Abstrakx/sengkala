// 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
// Demo_Presets Summon Mode: dua repo fiktif bawaan yang berjalan offline lewat
// pipeline yang sama dengan repo GitHub sungguhan (filterTree -> rankCandidates).
//
// 🔴 [CRITICAL - SECURITY & SANDBOX]
// Semua isi file di sini hanya TEKS. Tidak pernah dieksekusi, tidak ada fetch,
// dan tidak ada akses jaringan (Requirement 5.2). Preset memuat file noise
// (node_modules, lockfile, biner, .min.js) agar Tree_Filter benar-benar teruji.

import { filterTree } from "./treeFilter";
import { rankCandidates } from "./rank";
import type {
  DemoPreset,
  GitTreeEntry,
  ScoredCandidateInput,
  SummonSuccessResponse,
} from "./types";

const encoder = new TextEncoder();

/** Entri blob dengan ukuran byte UTF-8 yang dihitung dari isi file. */
function blob(path: string, source: string): GitTreeEntry {
  return { path, type: "blob", size: encoder.encode(source).length };
}

// ---------------------------------------------------------------------------
// Preset A: "Kampung Tuyul Storefront" (JS/jQuery + PHP)
// ---------------------------------------------------------------------------

const A_PROFILE_JS = `// Tuyul's profile widget (legacy)
function renderUserBio() {
  const raw = window.location.hash.slice(1);
  if (!raw) return;
  const bio = decodeURIComponent(raw);
  $('#bio').html(bio);
}

$(document).ready(function () {
  renderUserBio();
});
`;

const A_DISCOUNT_JS = `// Santet discount calculator (legacy)
function applyDiscount(formula) {
  const result = eval(formula);
  return Number(result);
}
`;

const A_LOGIN_PHP = `<?php
// Ruwatan needed: the old gate of the warung
$name = $_POST['name'];
$sql = "SELECT * FROM users WHERE name = '" . $name . "'";
$row = mysqli_query($db, $sql);
$prefs = unserialize($_COOKIE['prefs']);
system("echo " . $name);
`;

const A_README = `# Kampung Tuyul Storefront

A tiny shop whose counter is haunted. Nothing here is runnable.
`;

const A_SAFE_JS = `// Plain helper without any dangerous sink
export function formatRupiah(amount) {
  return "Rp " + Number(amount).toLocaleString("id-ID");
}
`;

/** Noise yang HARUS dibuang Tree_Filter: ada pola berbahaya agar kebocoran terdeteksi. */
const A_NOISE_NODE_MODULE = `module.exports = function (s) { return eval(s); };\n`;

const A_FILES: Record<string, string> = {
  "src/profile-widget.js": A_PROFILE_JS,
  "src/discount-calc.js": A_DISCOUNT_JS,
  "legacy/login.php": A_LOGIN_PHP,
  "src/format.js": A_SAFE_JS,
  "README.md": A_README,
  "node_modules/evil-pkg/index.js": A_NOISE_NODE_MODULE,
};

const A_TREE: GitTreeEntry[] = [
  { path: "src", type: "tree" },
  { path: "legacy", type: "tree" },
  { path: "node_modules", type: "tree" },
  ...Object.entries(A_FILES).map(([path, source]) => blob(path, source)),
  // Noise tanpa isi: lockfile, biner, bundle minified, blob kosong, blob raksasa.
  { path: "package-lock.json", type: "blob", size: 48213 },
  { path: "assets/kemenyan.png", type: "blob", size: 9120 },
  { path: "dist/bundle.min.js", type: "blob", size: 15400 },
  { path: "src/empty.js", type: "blob", size: 0 },
  { path: "data/huge-dump.json", type: "blob", size: 5_000_000 },
];

// ---------------------------------------------------------------------------
// Preset B: "Banaspati Admin Panel" (Python + JS)
// ---------------------------------------------------------------------------

const B_REPORT_PY = `# Banaspati report runner (legacy)
import os
import pickle
import yaml

def run_report(name, blob, cfg):
    os.system("report --name " + name)
    data = pickle.loads(blob)
    conf = yaml.load(cfg)
    return data, conf
`;

const B_LOGIN_JS = `// Banaspati login query (legacy)
function login(db, username, password) {
  const sql = "SELECT * FROM users WHERE name = '" + username +
    "' AND pass = '" + password + "'";
  return db.query(sql);
}
`;

const B_MERGE_JS = `// Genderuwo settings merge (legacy)
function merge(target, source) {
  for (const key in source) {
    if (typeof source[key] === "object" && source[key] !== null) {
      target[key] = target[key] || {};
      merge(target[key], source[key]);
    } else {
      target[key] = source[key];
    }
  }
  return target;
}
`;

const B_SAFE_PY = `# Pure helper, no dangerous calls
def rupiah(amount):
    return "Rp {:,}".format(int(amount))
`;

const B_NOISE_LOCK = `lockfileVersion: 9\n`;

const B_FILES: Record<string, string> = {
  "admin/report.py": B_REPORT_PY,
  "admin/login.js": B_LOGIN_JS,
  "admin/settings-merge.js": B_MERGE_JS,
  "admin/util.py": B_SAFE_PY,
  "pnpm-lock.yaml": B_NOISE_LOCK,
  "vendor/node_modules/dukun/run.js": "eval(process.argv[2]);\n",
};

const B_TREE: GitTreeEntry[] = [
  { path: "admin", type: "tree" },
  ...Object.entries(B_FILES).map(([path, source]) => blob(path, source)),
  { path: "static/wayang.woff2", type: "blob", size: 31000 },
  { path: "static/app.min.js", type: "blob", size: 22000 },
];

/** Tepat 2 preset offline (Requirement 5.1). */
export const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    id: "preset-a",
    label: "Kampung Tuyul Storefront (jQuery, eval, PHP)",
    tree: A_TREE,
    files: A_FILES,
  },
  {
    id: "preset-b",
    label: "Banaspati Admin Panel (Python, SQL, __proto__)",
    tree: B_TREE,
    files: B_FILES,
  },
];

/**
 * Menjalankan preset lewat pipeline yang sama dengan repo live, tanpa jaringan:
 * filterTree -> ambil isi dari `files` -> rankCandidates (scoreJsLike/scoreOther).
 *
 * Mengembalikan `null` untuk id yang tidak dikenal. Deterministik: input yang
 * sama selalu menghasilkan urutan yang sama (Requirement 5.5).
 */
export function runDemoPreset(
  id: DemoPreset["id"] | string,
): SummonSuccessResponse | null {
  const preset = DEMO_PRESETS.find((p) => p.id === id);
  if (!preset) return null;

  const candidates: ScoredCandidateInput[] = [];
  for (const entry of filterTree(preset.tree)) {
    const source = Object.hasOwn(preset.files, entry.path)
      ? preset.files[entry.path]
      : undefined;
    if (source !== undefined) candidates.push({ path: entry.path, source });
  }

  return {
    suspects: rankCandidates(candidates),
    truncated: false,
    usedDemoPreset: true,
  };
}
