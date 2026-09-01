"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

type Item = {
  title: string;
  excerpt: string;
  author: string;
  href: string;
  meta?: string;
};

type Section = {
  id: string;
  title: string;
  url: string;
  count: number;
  items: Item[];
};

type Result = {
  ok: boolean;
  error?: string;
  hint?: string;
  mode?: string;
  pageUrl?: string;
  pageTitle?: string;
  isSignIn?: boolean;
  cookieCount?: number;
  elapsedMs?: number;
  items?: Item[];
  sections?: Section[];
  html?: string;
  markdown?: string;
  digestPath?: string;
  debugger?: { url: string; port: string; source: string } | null;
  screenshot?: { url: string; path: string; size: number };
  recording?: {
    frameCount: number;
    fps: number;
    framesUrl: string;
    videoUrl: string | null;
    encodeError: string | null;
  };
};

type Probe = {
  ok: boolean;
  port?: string;
  source?: string;
  hint?: string;
};

export default function ZhihuPage() {
  const [busy, setBusy] = useState<"attach" | "profile" | "probe" | null>(
    null,
  );
  const [result, setResult] = useState<Result | null>(null);
  const [probe, setProbe] = useState<Probe | null>(null);
  const [error, setError] = useState<string | null>(null);

  const checkProbe = useCallback(async () => {
    setBusy("probe");
    setError(null);
    try {
      const res = await fetch("/api/zhihu/recommend?probe=1", {
        cache: "no-store",
      });
      const data = (await res.json()) as Probe;
      setProbe(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);

  const run = useCallback(async (mode: "attach" | "profile") => {
    setBusy(mode);
    setError(null);
    try {
      const res = await fetch(`/api/zhihu/recommend?mode=${mode}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as Result;
      if (!res.ok && !data.html && !data.markdown) {
        throw new Error(data.error || data.hint || `HTTP ${res.status}`);
      }
      setResult(data);
      if (!data.ok && data.error) setError(data.error);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#fee2e2_0%,_#fff7ed_42%,_#fafaf9_100%)] text-stone-900">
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
            <span className="font-mono text-xs tracking-[0.18em] text-red-800/80 uppercase">
              知乎推荐
            </span>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            知乎综合速览 → Markdown
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-stone-600">
            用{" "}
            <code className="font-mono text-sm">Bun.WebView</code>（Chrome
            后端）依次抓取<strong>推荐、热榜、专栏、圈子</strong>
            各前 10 条，合并成带摘要的统一文档。须连上
            <strong>带调试端口的本机 Chrome</strong>，才能复用登录 Cookie。
          </p>
        </header>

        <section className="space-y-3 rounded-xl border border-red-200/80 bg-white/80 p-5 text-sm leading-relaxed">
          <h2 className="text-base font-semibold">为什么开了调试仍是登录页？</h2>
          <p className="text-stone-700">
            常见有两类原因：① 调试端口没真正连上时，会开一个<strong>空配置</strong>
            Chrome；② 在 Next
            路由进程里直连 CDP 时，偶发拿到<strong>无登录 Cookie</strong>
            的新标签。当前实现已改为在独立{" "}
            <code className="font-mono text-xs">bun</code>{" "}
            子进程里附加你的 Chrome，与命令行抓取同一路径。
          </p>
          <ol className="list-decimal space-y-2 pl-5 text-stone-700">
            <li>
              保持 Chrome 开着远程调试（
              <code className="font-mono text-xs">9222</code> / DevToolsActivePort）
            </li>
            <li>
              在<strong>同一个</strong> Chrome 窗口打开{" "}
              <code className="font-mono text-xs">https://www.zhihu.com/</code>{" "}
              确认能看到推荐流
            </li>
            <li>
              可先点「检测调试端口」，再点「附加 Chrome」
            </li>
          </ol>
          <p className="text-stone-600">
            若需从零启动带登录配置的调试 Chrome：
          </p>
          <pre className="overflow-x-auto rounded-md bg-stone-900 p-3 font-mono text-[11px] text-emerald-100">
{`# 先完全退出 Chrome，再执行：
/Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome \\
  --remote-debugging-port=9222 --start-fullscreen`}
          </pre>
          <p className="text-stone-600">
            抓取开始后会通过 CDP 把当前 Chrome 窗口切到全屏，并把视口拉到屏幕分辨率再录制；结束后会尽量恢复普通窗口。
          </p>
        </section>

        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 whitespace-pre-wrap"
          >
            {error}
          </div>
        ) : null}

        {probe ? (
          <div
            className={`rounded-lg border px-4 py-3 text-sm ${
              probe.ok
                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                : "border-amber-300 bg-amber-50 text-amber-950"
            }`}
          >
            {probe.ok
              ? `调试端口可用：${probe.port}（${probe.source}）`
              : probe.hint}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void checkProbe()}
            disabled={busy !== null}
            className="inline-flex h-11 items-center rounded-md border border-stone-400/70 bg-white/80 px-5 text-sm font-medium transition hover:bg-white disabled:opacity-50"
          >
            {busy === "probe" ? "检测中…" : "检测调试端口"}
          </button>
          <button
            type="button"
            onClick={() => void run("attach")}
            disabled={busy !== null}
            className="inline-flex h-11 items-center rounded-md bg-red-800 px-5 text-sm font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
          >
            {busy === "attach" ? "抓取中…" : "附加 Chrome（推荐）"}
          </button>
          <button
            type="button"
            onClick={() => void run("profile")}
            disabled={busy !== null}
            className="inline-flex h-11 items-center rounded-md border border-stone-400/70 bg-white/80 px-5 text-sm font-medium transition hover:bg-white disabled:opacity-50"
          >
            {busy === "profile" ? "抓取中…" : "使用配置目录"}
          </button>
        </div>

        {result ? (
          <section className="space-y-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-stone-500">模式</dt>
              <dd className="font-mono">{result.mode}</dd>
              <dt className="text-stone-500">耗时</dt>
              <dd className="font-mono">{result.elapsedMs} ms</dd>
              <dt className="text-stone-500">页面</dt>
              <dd className="font-mono break-all text-xs">
                {result.pageTitle} · {result.pageUrl}
              </dd>
              <dt className="text-stone-500">条数</dt>
              <dd className="font-mono">
                {result.sections
                  ? result.sections
                      .map((s) => `${s.title} ${s.count}`)
                      .join(" · ")
                  : (result.items?.length ?? 0)}
              </dd>
              {result.digestPath ? (
                <>
                  <dt className="text-stone-500">文档</dt>
                  <dd className="font-mono text-xs">{result.digestPath}</dd>
                </>
              ) : null}
              {result.debugger ? (
                <>
                  <dt className="text-stone-500">调试端口</dt>
                  <dd className="font-mono text-xs">
                    {result.debugger.port} · {result.debugger.source}
                  </dd>
                </>
              ) : null}
              {result.cookieCount != null ? (
                <>
                  <dt className="text-stone-500">页面 Cookie 数</dt>
                  <dd className="font-mono">{result.cookieCount}</dd>
                </>
              ) : null}
            </dl>

            {result.hint ? (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 whitespace-pre-wrap">
                {result.hint}
              </p>
            ) : null}

            {result.recording && result.recording.frameCount > 0 ? (
              <div className="space-y-2">
                <h2 className="text-lg font-semibold">操作录像</h2>
                <p className="text-sm text-stone-600">
                  共 {result.recording.frameCount} 帧（约 {result.recording.fps}{" "}
                  fps）
                  {result.recording.encodeError
                    ? " · 未检测到 ffmpeg，使用浏览器合成回放"
                    : null}
                </p>
                {result.recording.videoUrl ? (
                  <video
                    key={result.recording.videoUrl}
                    src={result.recording.videoUrl}
                    controls
                    playsInline
                    className="w-full max-w-3xl rounded-md border border-stone-300/80 bg-black"
                  />
                ) : (
                  <RecordingPlayer
                    framesUrl={result.recording.framesUrl}
                    fps={result.recording.fps}
                  />
                )}
              </div>
            ) : null}

            {result.screenshot?.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={result.screenshot.url}
                alt="知乎页面截图"
                className="w-full max-w-3xl rounded-md border border-stone-300/80 bg-white"
              />
            ) : null}

            {result.html || result.markdown ? (
              <>
                <div>
                  <h2 className="mb-2 text-lg font-semibold">综合速览预览</h2>
                  <p className="mb-3 text-sm text-stone-600">
                    含摘要 + 推荐 / 热榜 / 专栏 / 圈子各 Top 10（列表摘要）
                    {result.digestPath
                      ? `，已写入 ${result.digestPath}`
                      : ""}
                  </p>
                  <HtmlPreview
                    html={
                      result.html ||
                      `<pre>${(result.markdown || "")
                        .replaceAll("&", "&amp;")
                        .replaceAll("<", "&lt;")
                        .replaceAll(">", "&gt;")}</pre>`
                    }
                  />
                </div>
                <details className="rounded-lg border border-stone-200 bg-white/70 p-3 text-sm">
                  <summary className="cursor-pointer font-medium">
                    HTML 源码
                  </summary>
                  <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-stone-700">
                    {result.html || result.markdown}
                  </pre>
                </details>
              </>
            ) : null}
          </section>
        ) : null}
      </main>
    </div>
  );
}

function RecordingPlayer({
  framesUrl,
  fps,
}: {
  framesUrl: string;
  fps: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [urls, setUrls] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const [webmUrl, setWebmUrl] = useState<string | null>(null);
  const [status, setStatus] = useState("加载帧…");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch(framesUrl, { cache: "no-store" });
        const data = (await res.json()) as { ok: boolean; urls: string[] };
        if (cancelled) return;
        if (!data.ok || !data.urls?.length) {
          setStatus("没有可播放的帧");
          return;
        }
        setUrls(data.urls);
        setStatus(`已加载 ${data.urls.length} 帧`);
      } catch (e) {
        if (!cancelled) {
          setStatus(e instanceof Error ? e.message : String(e));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [framesUrl]);

  const play = useCallback(async () => {
    if (!urls.length || !canvasRef.current) return;
    setPlaying(true);
    setStatus("播放中…");
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const images: HTMLImageElement[] = [];
    for (const src of urls) {
      const img = new Image();
      img.src = src;
      await img.decode().catch(() => undefined);
      images.push(img);
    }
    if (images[0]) {
      canvas.width = images[0].naturalWidth || 1280;
      canvas.height = images[0].naturalHeight || 720;
    }

    const stream = canvas.captureStream(fps);
    const chunks: BlobPart[] = [];
    let recorder: MediaRecorder | null = null;
    try {
      recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
          ? "video/webm;codecs=vp9"
          : "video/webm",
      });
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.start();
    } catch {
      recorder = null;
    }

    const delay = Math.max(80, Math.round(1000 / fps));
    for (const img of images) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      await new Promise((r) => setTimeout(r, delay));
    }

    if (recorder && recorder.state !== "inactive") {
      await new Promise<void>((resolve) => {
        recorder!.onstop = () => resolve();
        recorder!.stop();
      });
      const blob = new Blob(chunks, { type: "video/webm" });
      setWebmUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
      setStatus("已生成 WebM 录像");
    } else {
      setStatus("播放完成（当前浏览器无法 MediaRecorder 导出）");
    }
    setPlaying(false);
  }, [urls, fps]);

  return (
    <div className="space-y-3">
      <canvas
        ref={canvasRef}
        className="w-full max-w-3xl rounded-md border border-stone-300/80 bg-black"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void play()}
          disabled={playing || urls.length === 0}
          className="inline-flex h-10 items-center rounded-md bg-stone-900 px-4 text-sm font-medium text-white disabled:opacity-50"
        >
          {playing ? "合成中…" : "播放并导出录像"}
        </button>
        <span className="text-xs text-stone-500">{status}</span>
      </div>
      {webmUrl ? (
        <video
          key={webmUrl}
          src={webmUrl}
          controls
          playsInline
          className="w-full max-w-3xl rounded-md border border-stone-300/80 bg-black"
        />
      ) : null}
    </div>
  );
}

function HtmlPreview({ html }: { html: string }) {
  return (
    <div
      className="markdown-preview zhihu-digest-preview space-y-3 rounded-lg border border-stone-200 bg-white/90 p-5 text-sm leading-relaxed"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
