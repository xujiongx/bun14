"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

type DemoResult = {
  ok: boolean;
  error?: string;
  elapsedMs?: number;
  title?: string;
  url?: string;
  homeTitle?: string;
  bytesWritten?: number;
  screenshot?: {
    path: string;
    url: string;
    size: number;
    type: string;
  };
  snippet?: string;
};

function formatBytes(n?: number) {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function WebViewPage() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DemoResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runDemo = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/webview/demo", { cache: "no-store" });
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
  }, []);

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#dbeafe_0%,_#f8fafc_42%,_#e2e8f0_100%)] text-slate-900">
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-14 sm:px-10">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link
              href="/"
              className="text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
            >
              ← 演示列表
            </Link>
            <span className="text-slate-300">/</span>
            <span className="font-mono text-xs tracking-[0.18em] text-sky-800/80 uppercase">
              Bun.WebView
            </span>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            五步完成无头浏览器
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-600">
            内置自动化，无需 Puppeteer / Playwright。macOS 使用系统
            WebKit；点击为真实可信输入。需使用{" "}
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

        <section className="space-y-4">
          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-4 font-mono text-[12px] leading-relaxed text-sky-100">
{`await using view = new Bun.WebView({ width: 800, height: 600 });
await view.navigate("https://bun.sh");
await view.click("a[href='/docs']");
const title = await view.evaluate("document.title");
await Bun.write("page.png", await view.screenshot());`}
          </pre>

          <button
            type="button"
            onClick={runDemo}
            disabled={busy}
            className="inline-flex h-11 items-center justify-center rounded-md bg-sky-800 px-5 text-sm font-medium text-white transition hover:bg-sky-700 disabled:opacity-50"
          >
            {busy ? "运行中…" : "运行 Bun.WebView 演示"}
          </button>

          {result?.ok ? (
            <div className="space-y-4 text-sm">
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                <dt className="text-slate-500">耗时</dt>
                <dd className="font-mono">{result.elapsedMs} ms</dd>
                <dt className="text-slate-500">title →</dt>
                <dd className="font-mono font-medium text-sky-900">
                  {JSON.stringify(result.title)}
                </dd>
                <dt className="text-slate-500">url</dt>
                <dd className="font-mono break-all">{result.url}</dd>
                <dt className="text-slate-500">截图</dt>
                <dd className="font-mono">
                  {result.screenshot?.path} (
                  {formatBytes(result.screenshot?.size)})
                </dd>
              </dl>

              {result.screenshot?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={result.screenshot.url}
                  alt="Bun.WebView 截取的 bun.sh 文档页"
                  className="w-full max-w-3xl rounded-md border border-slate-300/80 bg-white shadow-sm"
                />
              ) : null}
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
