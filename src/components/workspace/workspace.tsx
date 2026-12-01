"use client";

import Editor, { type BeforeMount, type OnMount } from "@monaco-editor/react";
import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { MentorPanel } from "./mentor-panel";
import { RajahGraph } from "@/components/rajah/rajah-graph";
import { buttonClass } from "@/components/ui/button";
import { DiffView } from "@/components/ui/diff-view";
import { Sprite } from "@/components/ui/sprite";
import { diffLines, trimContext } from "@/lib/diff";
import { previewGraph } from "@/missions/preview-graph";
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

  const graph = useMemo(() => previewGraph(mission.id, "cursed"), [mission.id]);
  const diff = useMemo(
    () => trimContext(diffLines(mission.vulnerableCode, code), 1),
    [mission.vulnerableCode, code],
  );
  const changed = code !== mission.vulnerableCode;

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
      <header className="flex h-12 shrink-0 flex-wrap items-center gap-4 border-b border-bronze bg-ebony-deep px-6">
        <Sprite src="/sprites/ruwatan-seal.jpg" alt="Ruwatan seal" size={32} />
        <p className="font-mono text-xs font-bold">
          SENGKALA / BAB {String(mission.chapter).padStart(2, "0")}: {mission.title.toUpperCase()}
        </p>
        <div className="ml-auto flex items-center gap-3">
          <span className="flex h-8 items-center gap-2 border border-crimson bg-crimson-wash px-3 font-mono text-[11px] font-bold text-crimson-light">
            <Sprite src="/sprites/pedupaan-kemenyan.jpg" alt="" size={20} />
            SENGKALA AKTIF: LINE {mission.sinkLine}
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
          <div className="flex items-center gap-3 border-2 border-crimson bg-ebony p-3">
            <Sprite src={mission.sprite} alt={`${mission.epithet} sprite`} size={56} className="h-14 w-14 shrink-0" />
            <div>
              <p className="font-mono text-[10px] font-bold text-crimson-light">
                ACTIVE SPIRIT | {mission.cwe}
              </p>
              <h1 className="font-mono text-base font-bold">
                {mission.id.toUpperCase()} ({mission.epithet.toUpperCase()})
              </h1>
              <p className="text-[11px] text-sandstone">Patch the sink on line {mission.sinkLine} to perform Ruwatan.</p>
            </div>
          </div>

          <section aria-label="Rajah taint map" className="flex min-h-[420px] flex-1 flex-col border border-bronze-bright bg-ebony-deep">
            <h2 className="border-b border-bronze p-3 font-mono text-[11px] font-bold tracking-wide text-brass">
              RAJAH TAINT MAP | 1 CURSED PATH
            </h2>
            <div className="min-h-0 flex-1">
              <RajahGraph graph={graph} onJumpToLine={jumpToLine} />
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

          <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-bronze bg-ebony-deep p-3">
            <div className="flex min-w-[150px] flex-col border border-bronze-bright p-2 font-mono text-[10px]">
              <span className="font-bold text-sandstone">GATE 1: FUNCTIONAL CHECK</span>
              <span className="text-sandstone-dim">[PENDING] Normal input untested</span>
            </div>
            <div className="flex min-w-[150px] flex-col border border-bronze-bright p-2 font-mono text-[10px]">
              <span className="font-bold text-sandstone">GATE 2: EXPLOIT PAYLOAD</span>
              <span className="text-sandstone-dim">[PENDING] Payloads not fired</span>
            </div>
            <button
              type="button"
              disabled
              title="The live sandbox harness is built in the Ruwatan phase"
              className={`${buttonClass("brass")} ml-auto`}
            >
              [ PERFORM RUWATAN (CTRL+ENTER) ]
            </button>
            <button
              type="button"
              onClick={() => setShowDiff((v) => !v)}
              aria-pressed={showDiff}
              className={buttonClass("ghost")}
            >
              {showDiff ? "[ HIDE DIFF ]" : "[ VIEW DIFF ]"}
            </button>
          </div>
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
> Status: waiting for the Ruwatan harness`}
            </pre>
          </section>
        </aside>
      </div>
    </div>
  );
}
