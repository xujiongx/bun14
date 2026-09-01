"use client";

import Link from "next/link";
import { useCallback, useState } from "react";

type ProcessResult = {
  ok: boolean;
  error?: string;
  elapsedMs?: number;
  bytesWritten?: number;
  source?: {
    path: string;
    width: number;
    height: number;
    format: string;
    size: number;
  };
  output?: {
    path: string;
    url: string;
    width: number;
    height: number;
    format: string;
    size: number;
  };
  snippet?: string;
};

function formatBytes(n?: number) {
  if (n == null) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImagePage() {
  const [busy, setBusy] = useState<"process" | "stream" | "upload" | null>(
    null,
  );
  const [processResult, setProcessResult] = useState<ProcessResult | null>(
    null,
  );
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [uploadUrl, setUploadUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runProcess = useCallback(async () => {
    setBusy("process");
    setError(null);
    try {
      const res = await fetch("/api/image/process", { cache: "no-store" });
      const data = (await res.json()) as ProcessResult;
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setProcessResult(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);

  const runStream = useCallback(async () => {
    setBusy("stream");
    setError(null);
    try {
      const res = await fetch(`/api/image/stream?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      setStreamUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);

  const runUpload = useCallback(async (file: File) => {
    setBusy("upload");
    setError(null);
    try {
      const body = new FormData();
      body.set("image", file);
      const res = await fetch("/api/image/stream", {
        method: "POST",
        body,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      setUploadUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }, []);

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#e8f0ea_0%,_#f7f5f0_45%,_#efe8dc_100%)] text-stone-900">
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-6 py-14 sm:px-10">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link
              href="/"
              className="text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-stone-800"
            >
              ← 演示列表
            </Link>
            <span className="text-stone-300">/</span>
            <span className="font-mono text-xs tracking-[0.18em] text-emerald-800/80 uppercase">
              Bun.Image
            </span>
          </div>
          <h1 className="font-[family-name:var(--font-geist-sans)] text-4xl font-semibold tracking-tight sm:text-5xl">
            图片处理管线演示
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-stone-600">
            通过服务端路由体验原生{" "}
            <code className="rounded bg-stone-900/5 px-1.5 py-0.5 font-mono text-sm">
              Bun.Image
            </code>{" "}
            API：缩放、旋转、WebP 编码，以及把 JPEG 流式写入 Response。需使用{" "}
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

        <section className="grid gap-8 lg:grid-cols-2">
          <article className="space-y-4">
            <div className="space-y-2">
              <h2 className="text-xl font-semibold tracking-tight">
                1. 文件管线 → 写入磁盘
              </h2>
              <p className="text-sm leading-relaxed text-stone-600">
                读取 <code className="font-mono">public/photo.jpg</code>
                ，缩放到 1024² 内、旋转 90°、以 WebP q85 编码，写入{" "}
                <code className="font-mono">data/output/thumb.webp</code>。
              </p>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-stone-900 p-4 font-mono text-[12px] leading-relaxed text-emerald-100">
{`await Bun.file("photo.jpg")
  .image()
  .resize(1024, 1024, { fit: "inside" })
  .rotate(90)
  .webp({ quality: 85 })
  .write("thumb.webp");`}
            </pre>
            <button
              type="button"
              onClick={runProcess}
              disabled={busy !== null}
              className="inline-flex h-11 items-center justify-center rounded-md bg-emerald-800 px-5 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {busy === "process" ? "处理中…" : "运行 process API"}
            </button>

            {processResult?.ok ? (
              <div className="space-y-3 text-sm">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                  <dt className="text-stone-500">耗时</dt>
                  <dd className="font-mono">{processResult.elapsedMs} ms</dd>
                  <dt className="text-stone-500">源图</dt>
                  <dd className="font-mono">
                    {processResult.source?.width}×{processResult.source?.height}{" "}
                    {processResult.source?.format} (
                    {formatBytes(processResult.source?.size)})
                  </dd>
                  <dt className="text-stone-500">输出</dt>
                  <dd className="font-mono">
                    {processResult.output?.width}×{processResult.output?.height}{" "}
                    {processResult.output?.format} (
                    {formatBytes(processResult.output?.size)})
                  </dd>
                  <dt className="text-stone-500">写入字节</dt>
                  <dd className="font-mono">
                    {formatBytes(processResult.bytesWritten)}
                  </dd>
                </dl>
                {processResult.output?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={processResult.output.url}
                    alt="生成的 WebP 缩略图"
                    className="max-h-80 w-auto max-w-full rounded-md border border-stone-300/80 bg-white object-contain"
                  />
                ) : null}
              </div>
            ) : null}
          </article>

          <article className="space-y-4">
            <div className="space-y-2">
              <h2 className="text-xl font-semibold tracking-tight">
                2. 流式写入 Response
              </h2>
              <p className="text-sm leading-relaxed text-stone-600">
                生成宽 200px 的 JPEG，直接作为 Response body 返回（GET
                使用示例图；POST 接受上传）。
              </p>
            </div>
            <pre className="overflow-x-auto rounded-lg bg-stone-900 p-4 font-mono text-[12px] leading-relaxed text-emerald-100">
{`return new Response(
  new Bun.Image(upload).resize(200).jpeg()
);`}
            </pre>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={runStream}
                disabled={busy !== null}
                className="inline-flex h-11 items-center justify-center rounded-md bg-stone-900 px-5 text-sm font-medium text-white transition hover:bg-stone-700 disabled:opacity-50"
              >
                {busy === "stream" ? "生成中…" : "流式返回示例 JPEG"}
              </button>
              <label className="inline-flex h-11 cursor-pointer items-center justify-center rounded-md border border-stone-400/70 bg-white/70 px-5 text-sm font-medium transition hover:bg-white disabled:opacity-50">
                {busy === "upload" ? "上传中…" : "上传 → 缩略图"}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={busy !== null}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void runUpload(file);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4">
              {streamUrl ? (
                <figure className="space-y-2">
                  <figcaption className="text-xs tracking-wide text-stone-500">
                    GET /api/image/stream
                  </figcaption>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={streamUrl}
                    alt="流式返回的 JPEG 缩略图"
                    className="rounded-md border border-stone-300/80 bg-white"
                  />
                </figure>
              ) : null}
              {uploadUrl ? (
                <figure className="space-y-2">
                  <figcaption className="text-xs tracking-wide text-stone-500">
                    POST 上传缩略图
                  </figcaption>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={uploadUrl}
                    alt="上传图片生成的缩略图"
                    className="rounded-md border border-stone-300/80 bg-white"
                  />
                </figure>
              ) : null}
            </div>
          </article>
        </section>

        <footer className="border-t border-stone-300/60 pt-6 text-sm text-stone-500">
          源图：{" "}
          <a
            className="underline decoration-stone-400 underline-offset-2"
            href="/photo.jpg"
          >
            /photo.jpg
          </a>
        </footer>
      </main>
    </div>
  );
}
