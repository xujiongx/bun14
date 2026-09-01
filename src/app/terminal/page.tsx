"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

type DemoResult = {
  ok: boolean;
  error?: string;
  elapsedMs?: number;
  exitCode?: number;
  cols?: number;
  rows?: number;
  raw?: string;
  plain?: string;
  snippet?: string;
  partial?: string;
};

/** Very small SGR → HTML for demo preview */
function ansiToHtml(input: string) {
  const esc = (s: string) =>
    s
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");

  const colors: Record<string, string> = {
    "30": "#52525b",
    "31": "#f87171",
    "32": "#4ade80",
    "33": "#facc15",
    "34": "#60a5fa",
    "35": "#e879f9",
    "36": "#22d3ee",
    "37": "#e4e4e7",
    "90": "#71717a",
    "91": "#fca5a5",
    "92": "#86efac",
    "93": "#fde047",
    "94": "#93c5fd",
    "95": "#f0abfc",
    "96": "#67e8f9",
    "97": "#fafafa",
  };

  let html = "";
  let open = false;
  const re = /\x1b\[([0-9;]*)m/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    html += esc(input.slice(last, m.index));
    last = m.index + m[0].length;
    const codes = (m[1] || "0").split(";");
    if (open) {
      html += "</span>";
      open = false;
    }
    if (codes.includes("0") || codes.includes("")) continue;
    const color = codes.map((c) => colors[c]).find(Boolean);
    if (color) {
      html += `<span style="color:${color}">`;
      open = true;
    }
  }
  html += esc(input.slice(last));
  if (open) html += "</span>";
  return html.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
}

export default function TerminalPage() {
  const [command, setCommand] = useState("echo Hello from PTY!");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DemoResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runDemo = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/terminal/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          command: `${command}\nexit\n`,
          cols: 80,
          rows: 24,
        }),
      });
      const data = (await res.json()) as DemoResult;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [command]);

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#d1fae5_0%,_#ecfdf5_40%,_#f0fdf4_100%)] text-stone-900">
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-14 sm:px-10">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link
              href="/"
              className="text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-stone-800"
            >
              ← 演示列表
            </Link>
            <span className="text-stone-300">/</span>
            <span className="font-mono text-xs tracking-[0.18em] text-emerald-900/80 uppercase">
              Bun.Terminal
            </span>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            伪终端（PTY）演示
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-stone-600">
            内置伪终端，无需 node-pty。把{" "}
            <code className="font-mono text-sm">terminal</code> 传给{" "}
            <code className="font-mono text-sm">Bun.spawn</code>
            ，写入输入、调整尺寸、读取彩色输出。需使用{" "}
            <code className="font-mono text-sm">bun --bun next dev</code>。
          </p>
        </header>

        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        ) : null}

        <section className="space-y-3">
          <pre className="overflow-x-auto rounded-lg bg-stone-950 p-4 font-mono text-[12px] leading-relaxed text-emerald-200">
{`const proc = Bun.spawn(["bash"], {
  terminal: {
    cols: 80,
    rows: 24,
    data(term, data) {
      process.stdout.write(data);
    },
  },
});

proc.terminal.write("echo Hello from PTY!\\n");`}
          </pre>

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              className="h-11 min-w-[12rem] flex-1 rounded-md border border-stone-300 bg-white/80 px-3 font-mono text-sm"
              placeholder="echo Hello from PTY!"
              aria-label="要写入 PTY 的命令"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !busy) void runDemo();
              }}
            />
            <button
              type="button"
              onClick={() => void runDemo()}
              disabled={busy}
              className="inline-flex h-11 items-center rounded-md bg-emerald-900 px-5 text-sm font-medium text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy ? "运行中…" : "运行 PTY 演示"}
            </button>
          </div>
          <p className="text-sm text-stone-600">
            默认命令即官方示例；也可改成{" "}
            <code className="font-mono text-xs">ls -la</code>、
            <code className="font-mono text-xs">uname -a</code> 等。
          </p>
        </section>

        {result?.ok ? (
          <section className="space-y-4 text-sm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
              <dt className="text-stone-500">耗时</dt>
              <dd className="font-mono">{result.elapsedMs} ms</dd>
              <dt className="text-stone-500">退出码</dt>
              <dd className="font-mono">{result.exitCode}</dd>
              <dt className="text-stone-500">尺寸</dt>
              <dd className="font-mono">
                {result.cols}×{result.rows}
              </dd>
            </dl>

            <div>
              <p className="mb-2 text-xs tracking-wide text-stone-500">
                终端输出（含 ANSI 颜色）
              </p>
              <pre
                className="max-h-96 overflow-auto rounded-lg border border-stone-700 bg-stone-950 p-4 font-mono text-[12px] leading-relaxed text-zinc-100"
                dangerouslySetInnerHTML={{
                  __html: ansiToHtml(result.raw ?? ""),
                }}
              />
            </div>

            <details className="rounded-lg border border-stone-200 bg-white/70 p-3">
              <summary className="cursor-pointer font-medium">
                去色纯文本
              </summary>
              <pre className="mt-3 overflow-x-auto whitespace-pre-wrap font-mono text-[11px] text-stone-700">
                {result.plain}
              </pre>
            </details>
          </section>
        ) : null}
      </main>
    </div>
  );
}
