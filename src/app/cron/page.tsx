"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type ParseResult = {
  ok: boolean;
  error?: string;
  expression?: string;
  tz?: string;
  next?: string | null;
  upcoming?: string[];
};

type JobStatus = {
  ok?: boolean;
  running?: boolean;
  cron?: string | null;
  startedAt?: string | null;
  ticks?: { at: string; cron: string; n: number }[];
  note?: string;
  error?: string;
};

type OsResult = {
  ok: boolean;
  error?: string;
  message?: string;
  title?: string;
  schedule?: string;
  howToCheck?: string;
};

function formatLocal(iso?: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("zh-CN", { hour12: false });
}

export default function CronPage() {
  const [expr, setExpr] = useState("*/15 * * * *");
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [job, setJob] = useState<JobStatus | null>(null);
  const [os, setOs] = useState<OsResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runParse = useCallback(async (expression = expr) => {
    setBusy("parse");
    setError(null);
    try {
      const res = await fetch(
        `/api/cron?expr=${encodeURIComponent(expression)}&count=5`,
        { cache: "no-store" },
      );
      const data = (await res.json()) as ParseResult;
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setParseResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, [expr]);

  const refreshJob = useCallback(async () => {
    try {
      const res = await fetch("/api/cron", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "status" }),
      });
      const data = (await res.json()) as JobStatus;
      if (res.ok) setJob(data);
    } catch {
      /* ignore poll errors */
    }
  }, []);

  const jobAction = useCallback(async (action: "start" | "stop") => {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch("/api/cron", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          // 演示用每分钟触发；文档示例为 */5
          expression: "* * * * *",
        }),
      });
      const data = (await res.json()) as JobStatus;
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setJob(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);

  const osAction = useCallback(async (method: "POST" | "DELETE") => {
    setBusy(method === "POST" ? "os-reg" : "os-rm");
    setError(null);
    try {
      const res = await fetch("/api/cron/os", { method });
      const data = (await res.json()) as OsResult;
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setOs(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const [parseRes, statusRes] = await Promise.all([
          fetch("/api/cron?expr=*/15%20*%20*%20*%20*&count=5", {
            cache: "no-store",
          }),
          fetch("/api/cron", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "status" }),
          }),
        ]);
        const parseData = (await parseRes.json()) as ParseResult;
        const statusData = (await statusRes.json()) as JobStatus;
        if (cancelled) return;
        if (parseRes.ok && parseData.ok) setParseResult(parseData);
        if (statusRes.ok) setJob(statusData);
      } catch {
        /* ignore initial load errors */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!job?.running) return;
    const id = setInterval(() => {
      void (async () => {
        try {
          const res = await fetch("/api/cron", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "status" }),
          });
          const data = (await res.json()) as JobStatus;
          if (res.ok) setJob(data);
        } catch {
          /* ignore */
        }
      })();
    }, 5000);
    return () => clearInterval(id);
  }, [job?.running]);

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#ffedd5_0%,_#fffbeb_42%,_#fef3c7_100%)] text-stone-900">
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-6 py-14 sm:px-10">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link
              href="/"
              className="text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-stone-800"
            >
              ← 演示列表
            </Link>
            <span className="text-stone-300">/</span>
            <span className="font-mono text-xs tracking-[0.18em] text-amber-900/80 uppercase">
              Bun.cron
            </span>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            定时任务演示
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-stone-600">
            解析 cron 表达式、进程内回调调度，以及向操作系统注册计划任务（macOS
            launchd / Linux crontab / Windows 任务计划程序）。需使用{" "}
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
          <h2 className="text-xl font-semibold tracking-tight">
            1. Bun.cron.parse()
          </h2>
          <pre className="overflow-x-auto rounded-lg bg-stone-900 p-4 font-mono text-[12px] leading-relaxed text-amber-100">
{`const next = Bun.cron.parse("*/15 * * * *");
// → 下一个匹配的本地时间 Date`}
          </pre>
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              className="h-11 min-w-[12rem] flex-1 rounded-md border border-stone-300 bg-white/80 px-3 font-mono text-sm"
              placeholder="*/15 * * * *"
              aria-label="cron 表达式"
            />
            <button
              type="button"
              onClick={() => void runParse()}
              disabled={busy !== null}
              className="inline-flex h-11 items-center rounded-md bg-amber-800 px-5 text-sm font-medium text-white transition hover:bg-amber-700 disabled:opacity-50"
            >
              {busy === "parse" ? "解析中…" : "解析下次触发"}
            </button>
          </div>
          {parseResult?.ok ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-stone-500">表达式</dt>
              <dd className="font-mono">{parseResult.expression}</dd>
              <dt className="text-stone-500">时区</dt>
              <dd className="font-mono">{parseResult.tz}</dd>
              <dt className="text-stone-500">下一次</dt>
              <dd className="font-mono">
                {formatLocal(parseResult.next)}{" "}
                <span className="text-stone-400">({parseResult.next})</span>
              </dd>
              <dt className="text-stone-500">后续 5 次</dt>
              <dd>
                <ul className="font-mono text-xs leading-relaxed">
                  {parseResult.upcoming?.map((t) => (
                    <li key={t}>{formatLocal(t)}</li>
                  ))}
                </ul>
              </dd>
            </dl>
          ) : null}
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold tracking-tight">
            2. 进程内回调（无需系统 cron）
          </h2>
          <pre className="overflow-x-auto rounded-lg bg-stone-900 p-4 font-mono text-[12px] leading-relaxed text-amber-100">
{`using job = Bun.cron("*/5 * * * *", async () => {
  await cleanupTempFiles();
});
job.cron;   // "*/5 * * * *"
job.unref(); // 允许进程退出
job.stop();  // 取消（或靠 using 自动 dispose）`}
          </pre>
          <p className="text-sm text-stone-600">
            演示使用每分钟触发（
            <code className="font-mono text-xs">* * * * *</code>
            ），便于观察；文档示例为每 5 分钟。任务不会重叠，
            <code className="font-mono text-xs">using</code>{" "}
            离开作用域会停止。
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void jobAction("start")}
              disabled={busy !== null || job?.running === true}
              className="inline-flex h-11 items-center rounded-md bg-stone-900 px-5 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
            >
              {busy === "start" ? "启动中…" : "启动进程内任务"}
            </button>
            <button
              type="button"
              onClick={() => void jobAction("stop")}
              disabled={busy !== null || !job?.running}
              className="inline-flex h-11 items-center rounded-md border border-stone-400/70 bg-white/70 px-5 text-sm font-medium transition hover:bg-white disabled:opacity-50"
            >
              {busy === "stop" ? "停止中…" : "停止任务"}
            </button>
            <button
              type="button"
              onClick={() => void refreshJob()}
              disabled={busy !== null}
              className="inline-flex h-11 items-center rounded-md border border-stone-400/70 bg-white/70 px-5 text-sm font-medium transition hover:bg-white disabled:opacity-50"
            >
              刷新状态
            </button>
          </div>
          {job ? (
            <div className="space-y-2 text-sm">
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                <dt className="text-stone-500">状态</dt>
                <dd className="font-mono">
                  {job.running ? "运行中" : "已停止"}
                  {job.cron ? ` · ${job.cron}` : ""}
                </dd>
                <dt className="text-stone-500">启动于</dt>
                <dd className="font-mono">{formatLocal(job.startedAt)}</dd>
              </dl>
              {job.ticks && job.ticks.length > 0 ? (
                <div>
                  <p className="mb-1 text-xs text-stone-500">最近触发</p>
                  <ul className="max-h-40 overflow-y-auto rounded-md border border-stone-200 bg-white/70 p-3 font-mono text-xs leading-relaxed">
                    {[...job.ticks].reverse().map((t) => (
                      <li key={`${t.n}-${t.at}`}>
                        #{t.n} · {formatLocal(t.at)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-stone-500">
                  {job.running
                    ? "已启动，等待下一分钟整点触发…"
                    : "尚无触发记录"}
                </p>
              )}
            </div>
          ) : null}
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold tracking-tight">
            3. 操作系统级计划任务
          </h2>
          <pre className="overflow-x-auto rounded-lg bg-stone-900 p-4 font-mono text-[12px] leading-relaxed text-amber-100">
{`await Bun.cron("./worker.ts", "30 2 * * MON", "weekly-report");

// worker.ts
export default {
  async scheduled(controller) {
    // controller.cron === "30 2 * * 1"
    // controller.scheduledTime === …
    await doWork();
  },
};`}
          </pre>
          <p className="text-sm text-stone-600">
            会向本机注册真实任务（标题{" "}
            <code className="font-mono text-xs">bun14-demo-weekly</code>
            ，每周一 02:30）。用完请点「移除」。
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void osAction("POST")}
              disabled={busy !== null}
              className="inline-flex h-11 items-center rounded-md bg-amber-800 px-5 text-sm font-medium text-white transition hover:bg-amber-700 disabled:opacity-50"
            >
              {busy === "os-reg" ? "注册中…" : "注册 OS 任务"}
            </button>
            <button
              type="button"
              onClick={() => void osAction("DELETE")}
              disabled={busy !== null}
              className="inline-flex h-11 items-center rounded-md border border-stone-400/70 bg-white/70 px-5 text-sm font-medium transition hover:bg-white disabled:opacity-50"
            >
              {busy === "os-rm" ? "移除中…" : "移除 OS 任务"}
            </button>
          </div>
          {os?.ok ? (
            <div className="rounded-lg border border-amber-200 bg-white/70 p-4 text-sm leading-relaxed">
              <p>{os.message}</p>
              {os.schedule ? (
                <p className="mt-1 font-mono text-xs text-stone-600">
                  {os.title} · {os.schedule}
                </p>
              ) : null}
              {os.howToCheck ? (
                <p className="mt-2 font-mono text-xs text-stone-500">
                  检查：{os.howToCheck}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
