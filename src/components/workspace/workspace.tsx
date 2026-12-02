"use client";

import Editor, { type BeforeMount, type OnMount } from "@monaco-editor/react";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { MentorPanel } from "./mentor-panel";
import { RajahGraph } from "@/components/rajah/rajah-graph";
import { buttonClass } from "@/components/ui/button";
import { DiffView } from "@/components/ui/diff-view";
import { Sprite } from "@/components/ui/sprite";
import { RuwatanPanel } from "@/components/ruwatan/ruwatan-panel";
import { getMissionFixture } from "@/lib/ruwatan/fixtures";
import { toFlowGraph } from "@/components/rajah/to-flow";
import { diffLines, trimContext } from "@/lib/diff";
import { scan } from "@/lib/scanner";
import type { MissionDefinition } from "@/missions/types";

type CodeEditor = Parameters<OnMount>[0];

const defineTheme: BeforeMount = (monaco) => {
  monaco.editor.defineTheme("sengkala", {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#0E0D0C",
      "editor.foreground": "#F2ECE1",
      "editorLineNumber.foreground": "#6E675E",
      "editorLineNumber.activeForeground": "#C99A49",
      "editor.lineHighlightBackground": "#181614",
      "editor.selectionBackground": "#3A3229",
    },
  });
};

/** Screen 03: Exorcism Workspace (graph, editor, mentor, console). */
export function Workspace({ mission }: { mission: MissionDefinition }) {
  const [code, setCode] = useState(mission.vulnerableCode);
  const [showDiff, setShowDiff] = useState(false);
  const editorRef = useRef<CodeEditor | null>(null);

  // 🟡 [CORE LOGIC - ENGINE & PEDAGOGY]
  // Rajah dipindai ulang dari kode di editor setiap perubahan (scan() murni, statis, jauh di bawah 50ms),
  // jadi graf merah berubah hijau giok begitu patch learner benar-benar menutup jalur source -> sink.
  const scanned = useMemo(() => scan(code), [code]);
  const graph = useMemo(() => toFlowGraph(scanned.graph, mission.id), [scanned, mission.id]);
  const cursedPaths = scanned.findings.length;
  const cleansed = !scanned.warning && cursedPaths === 0 && graph.nodes.length > 0;
  const diff = useMemo(
    () => trimContext(diffLines(mission.vulnerableCode, code), 1),
    [mission.vulnerableCode, code],
  );
  const changed = code !== mission.vulnerableCode;
  const fixture = getMissionFixture(mission.id);

  const jumpToLine = useCallback((line: number) => {
    const editor = editorRef.current;
    if (!editor) return;
    setShowDiff(false);
    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column: 1 });
    editor.focus();
  }, []);

  const onMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

  // Only mark the sink while its original text is still on that line, so the
  // band does not point at the wrong line after the learner edits above it.
  const sinkText = mission.vulnerableCode.split("\n")[mission.sinkLine - 1];
  const decorations = useRef<ReturnType<CodeEditor["createDecorationsCollection"]> | null>(null);
  const syncDecoration = (editor: CodeEditor) => {
    decorations.current?.clear();
    const model = editor.getModel();
    const stillThere =
      model !== null &&
      model.getLineCount() >= mission.sinkLine &&
      model.getLineContent(mission.sinkLine) === sinkText;
    if (!stillThere) return;
    decorations.current = editor.createDecorationsCollection([
      {
        range: { startLineNumber: mission.sinkLine, startColumn: 1, endLineNumber: mission.sinkLine, endColumn: 1 },
        options: { isWholeLine: true, className: "sink-line" },
      },
    ]);
  };

  return (
    <div className="flex min-h-screen flex-col xl:h-screen">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-bronze bg-ebony-deep px-4 py-2 sm:px-6">
        <Sprite src="/sprites/ruwatan-seal.jpg" alt="Ruwatan seal" size={32} />
        <p className="font-mono text-xs font-bold">
          SENGKALA / BAB {String(mission.chapter).padStart(2, "0")}: {mission.title.toUpperCase()}
        </p>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <span
            className={`flex h-8 items-center gap-2 border px-3 font-mono text-[11px] font-bold ${
              cleansed
                ? "border-jade bg-jade-wash text-jade-light"
                : "border-crimson bg-crimson-wash text-crimson-light"
            }`}
          >
            <Sprite src="/sprites/pedupaan-kemenyan.jpg" alt="" size={20} />
            {cleansed ? "SENGKALA CLEANSED" : `SENGKALA AKTIF: LINE ${mission.sinkLine}`}
          </span>
          <Link href="/primbon" className={buttonClass("ghost", "sm")}>
            [ &lt; PRIMBON ]
          </Link>
          <button
            type="button"
            onClick={() => setCode(mission.vulnerableCode)}
            disabled={!changed}
            className={buttonClass("crimson", "sm")}
          >
            [ RESET CODE ]
          </button>
        </div>
      </header>
      <div className="batik-trim shrink-0" aria-hidden="true" />

      <div className="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[340px_minmax(0,1fr)_380px]">
        {/* Left: spirit, Rajah graph, objective */}
        <aside className="flex min-h-0 flex-col gap-3 border-r border-bronze p-4">
          <div
            className={`flex items-center gap-3 border-2 bg-ebony p-3 ${
              cleansed ? "border-jade" : "border-crimson"
            }`}
          >
            <Sprite src={mission.sprite} alt={`${mission.epithet} sprite`} size={56} className="h-14 w-14 shrink-0" />
            <div>
              <p className={`font-mono text-[10px] font-bold ${cleansed ? "text-jade-light" : "text-crimson-light"}`}>
                {cleansed ? "CLEANSED SPIRIT" : "ACTIVE SPIRIT"} | {mission.cwe}
              </p>
              <h1 className="font-mono text-base font-bold">
                {mission.id.toUpperCase()} ({mission.epithet.toUpperCase()})
              </h1>
              <p className="text-[11px] text-sandstone">
                {cleansed
                  ? "Sink neutralized. Run Perform Ruwatan to verify both gates."
                  : `Patch the sink on line ${mission.sinkLine} to perform Ruwatan.`}
              </p>
            </div>
          </div>

          <section
            aria-label="Rajah taint map"
            className={`flex min-h-[420px] flex-1 flex-col border bg-ebony-deep ${
              cleansed ? "border-jade" : "border-bronze-bright"
            }`}
          >
            <h2
              aria-live="polite"
              className={`border-b p-3 font-mono text-[11px] font-bold tracking-wide ${
                cleansed
                  ? "border-jade text-jade-light"
                  : scanned.warning
                    ? "border-bronze text-crimson-light"
                    : "border-bronze text-brass"
              }`}
            >
              {scanned.warning
                ? "RAJAH TAINT MAP | SYNTAX ERROR"
                : cursedPaths > 0
                  ? `RAJAH TAINT MAP | ${cursedPaths} CURSED PATH${cursedPaths === 1 ? "" : "S"}`
                  : cleansed
                    ? "RAJAH TAINT MAP | CLEANSED (0 CURSED PATHS)"
                    : "RAJAH TAINT MAP | NO TAINT PATH FOUND"}
            </h2>
            <div className="min-h-0 flex-1">
              {scanned.warning ? (
                <p role="alert" className="m-3 border border-crimson bg-crimson-wash p-3 font-mono text-[11px] leading-5 text-crimson-light">
                  Line {scanned.warning.line}, column {scanned.warning.column}: {scanned.warning.message}
                  <br />
                  Fix the syntax and the Rajah will be drawn again.
                </p>
              ) : graph.nodes.length === 0 ? (
                <p className="m-3 border border-bronze-bright p-3 font-mono text-[11px] leading-5 text-sandstone">
                  No source-to-sink path in this code. If the vulnerable code was deleted instead of guarded, the
                  Ruwatan gates will still fail.
                </p>
              ) : (
                <RajahGraph graph={graph} onJumpToLine={jumpToLine} />
              )}
            </div>
          </section>

          <section aria-label="Ruwatan objective" className="border border-bronze-bright bg-ebony p-3">
            <h2 className="font-mono text-[10px] font-bold text-brass">RUWATAN REQUIREMENTS (2 GATES)</h2>
            <p className="mt-1 text-xs leading-5 text-sandstone">{mission.objective}</p>
          </section>
        </aside>

        {/* Center: editor and ruwatan bar */}
        <section aria-label="Code editor" className="flex min-h-[520px] min-w-0 flex-col border-r border-bronze">
          <div className="flex h-9 shrink-0 items-center border-b border-bronze bg-ebony-deep">
            <span className="flex h-full items-center border-r border-t-2 border-r-bronze border-t-brass bg-obsidian px-4 font-mono text-xs">
              {mission.fileName}
              {changed ? <span className="ml-2 text-brass" aria-label="unsaved changes">*</span> : null}
            </span>
          </div>

          <div className="relative min-h-0 flex-1">
            <Editor
              height="100%"
              language="javascript"
              theme="sengkala"
              value={code}
              beforeMount={defineTheme}
              onMount={(editor, monaco) => {
                onMount(editor, monaco);
                syncDecoration(editor);
              }}
              onChange={(value) => {
                setCode(value ?? "");
                if (editorRef.current) syncDecoration(editorRef.current);
              }}
              loading={<p className="p-4 font-mono text-xs text-sandstone">Lighting the kemenyan (loading editor)...</p>}
              options={{
                fontFamily: "var(--font-jetbrains), Consolas, monospace",
                fontSize: 14,
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                padding: { top: 12 },
                renderLineHighlight: "line",
              }}
            />
            {showDiff ? (
              <div className="absolute inset-0 overflow-auto bg-obsidian">
                <p className="border-b border-bronze p-3 font-mono text-[11px] font-bold text-brass">
                  PATCH DIFF: {mission.fileName}
                </p>
                <DiffView lines={diff} empty="No changes yet. Edit the code to see your patch." />
              </div>
            ) : null}
          </div>

          <div className="flex shrink-0 justify-end border-t border-bronze bg-ebony-deep px-3 pt-3">
            <button
              type="button"
              onClick={() => setShowDiff((v) => !v)}
              aria-pressed={showDiff}
              className={buttonClass("ghost", "sm")}
            >
              {showDiff ? "[ HIDE DIFF ]" : "[ VIEW DIFF ]"}
            </button>
          </div>
          {fixture ? (
            <RuwatanPanel fixture={fixture} learnerCode={code} />
          ) : (
            <p className="shrink-0 bg-ebony-deep p-3 font-mono text-[11px] text-sandstone">
              No Ruwatan fixture is available for this curse yet.
            </p>
          )}
        </section>

        {/* Right: mentor and console */}
        <aside className="flex min-h-0 flex-col overflow-y-auto">
          <MentorPanel key={mission.id} mission={mission} />
          <section aria-label="Exploit console" className="flex-1 p-4">
            <h2 className="font-mono text-[11px] font-bold tracking-[0.1em] text-brass">
              EXPLOIT CONSOLE | SANDBOXED IFRAME
            </h2>
            <pre className="mt-3 whitespace-pre-wrap font-mono text-[11px] leading-5 text-sandstone">
              {`$ ruwatan --target ${mission.fileName}
> [GATE 1] ${mission.functionalCases.length} functional case(s) queued
> [GATE 2] ${mission.exploitPayloads.length} exploit payload(s) queued
> Sandbox: iframe allow-scripts, no same-origin, 1500ms guard
> Status: ready, press PERFORM RUWATAN`}
            </pre>
          </section>
        </aside>
      </div>
    </div>
  );
}
