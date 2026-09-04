"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";

type LangCode = "eng" | "chi_sim" | "rus";

type WordBox = {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
};

type RecognizePage = {
  text: string;
  confidence: number;
  blocks?: Array<{
    paragraphs?: Array<{
      lines?: Array<{
        words?: Array<{
          text: string;
          confidence: number;
          bbox: { x0: number; y0: number; x1: number; y1: number };
        }>;
      }>;
    }>;
  }> | null;
};

const LANGS: {
  code: LangCode;
  label: string;
  demo: string;
  hint: string;
}[] = [
  {
    code: "eng",
    label: "English",
    demo: "/ocr/eng.png",
    hint: "拖入英文图片，或加载官方示例",
  },
  {
    code: "chi_sim",
    label: "中文",
    demo: "/ocr/chi_sim.png",
    hint: "拖入中文图片，或加载官方示例",
  },
  {
    code: "rus",
    label: "Русский",
    demo: "/ocr/rus.png",
    hint: "拖入俄文图片，或加载官方示例",
  },
];

function statusLabel(status: string) {
  const map: Record<string, string> = {
    "loading tesseract core": "加载 OCR 引擎",
    "initializing tesseract": "初始化引擎",
    "loading language traineddata": "下载语言包",
    "initializing api": "初始化 API",
    "recognizing text": "识别文字",
  };
  return map[status] ?? status;
}

export default function OcrPage() {
  const [lang, setLang] = useState<LangCode>("eng");
  const [previewUrl, setPreviewUrl] = useState<string | null>(LANGS[0].demo);
  const [sourceLabel, setSourceLabel] = useState("官方示例 · eng.png");
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [words, setWords] = useState<WordBox[]>([]);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showBoxes, setShowBoxes] = useState(true);

  const workerRef = useRef<{
    recognize: (
      image: string,
      options?: object,
      output?: object,
    ) => Promise<{ data: RecognizePage }>;
    terminate: () => Promise<unknown>;
  } | null>(null);
  const workerLangRef = useRef<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 });

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeObjectUrl();
      void workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [revokeObjectUrl]);

  const setFile = useCallback(
    (file: File) => {
      revokeObjectUrl();
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setPreviewUrl(url);
      setSourceLabel(file.name);
      setText(null);
      setConfidence(null);
      setWords([]);
      setElapsedMs(null);
      setError(null);
    },
    [revokeObjectUrl],
  );

  const loadDemo = useCallback(
    (code: LangCode) => {
      const entry = LANGS.find((l) => l.code === code)!;
      revokeObjectUrl();
      setLang(code);
      setPreviewUrl(entry.demo);
      setSourceLabel(`官方示例 · ${entry.demo.split("/").pop()}`);
      setText(null);
      setConfidence(null);
      setWords([]);
      setElapsedMs(null);
      setError(null);
      setProgress(0);
      setStatus(null);
    },
    [revokeObjectUrl],
  );

  const onDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file && file.type.startsWith("image/")) setFile(file);
      else setError("请拖入图片文件（PNG / JPEG / WebP 等）");
    },
    [setFile],
  );

  const onPick = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) setFile(file);
      e.target.value = "";
    },
    [setFile],
  );

  const ensureWorker = useCallback(async (code: LangCode) => {
    if (workerRef.current && workerLangRef.current === code) {
      return workerRef.current;
    }
    if (workerRef.current) {
      await workerRef.current.terminate();
      workerRef.current = null;
    }
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker(code, 1, {
      logger: (m: { progress?: number; status?: string }) => {
        if (typeof m.progress === "number") {
          setProgress(Math.round(m.progress * 100));
        }
        if (m.status) setStatus(m.status);
      },
    });
    workerRef.current = worker as NonNullable<typeof workerRef.current>;
    workerLangRef.current = code;
    return workerRef.current;
  }, []);

  const recognize = useCallback(async () => {
    if (!previewUrl) {
      setError("请先选择或拖入一张图片");
      return;
    }
    setBusy(true);
    setError(null);
    setText(null);
    setConfidence(null);
    setWords([]);
    setElapsedMs(null);
    setProgress(0);
    setStatus("准备中");
    const started = performance.now();
    try {
      const worker = await ensureWorker(lang);
      const result = await worker.recognize(previewUrl, {}, { text: true, blocks: true });
      const page = result.data;
      setText(page.text?.trim() || "（未识别到文字）");
      setConfidence(
        typeof page.confidence === "number" ? page.confidence : null,
      );
      const boxes: WordBox[] = [];
      for (const block of page.blocks ?? []) {
        for (const para of block.paragraphs ?? []) {
          for (const line of para.lines ?? []) {
            for (const word of line.words ?? []) {
              if (!word.text?.trim()) continue;
              boxes.push({
                text: word.text,
                confidence: word.confidence,
                bbox: word.bbox,
              });
            }
          }
        }
      }
      setWords(boxes);
      setElapsedMs(Math.round(performance.now() - started));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }, [ensureWorker, lang, previewUrl]);

  const current = LANGS.find((l) => l.code === lang)!;

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#dbeafe_0%,_#f8fafc_38%,_#e2e8f0_100%)] text-slate-900">
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-14 sm:px-10">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link
              href="/"
              className="text-slate-500 underline decoration-slate-300 underline-offset-2 hover:text-slate-800"
            >
              ← 演示列表
            </Link>
            <span className="text-slate-300">/</span>
            <span className="font-mono text-xs tracking-[0.18em] text-sky-900/70 uppercase">
              Tesseract.js
            </span>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            OCR 文字识别
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-slate-600">
            基于{" "}
            <a
              href="https://tesseract.projectnaptha.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-sky-800 underline underline-offset-2"
            >
              Tesseract.js
            </a>{" "}
            的浏览器端 OCR：拖入图片或加载示例，选择语言后识别段落与词级框。
          </p>
        </header>

        <div className="flex flex-wrap gap-2">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => loadDemo(l.code)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                lang === l.code
                  ? "bg-slate-900 text-white"
                  : "bg-white/80 text-slate-700 ring-1 ring-slate-200 hover:bg-white"
              }`}
            >
              {l.label} Demo
            </button>
          ))}
        </div>

        <section
          onDragEnter={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`relative overflow-hidden rounded-2xl border border-dashed transition ${
            dragging
              ? "border-sky-500 bg-sky-50/80"
              : "border-slate-300/80 bg-white/70"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-4 py-3 text-sm">
            <p className="text-slate-600">{current.hint}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-md bg-white px-3 py-1.5 text-sm font-medium text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                选择文件
              </button>
              <button
                type="button"
                disabled={busy || !previewUrl}
                onClick={() => void recognize()}
                className="rounded-md bg-sky-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "识别中…" : "开始识别"}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onPick}
              />
            </div>
          </div>

          <div className="relative min-h-[280px] bg-[linear-gradient(45deg,#f1f5f9_25%,transparent_25%),linear-gradient(-45deg,#f1f5f9_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#f1f5f9_75%),linear-gradient(-45deg,transparent_75%,#f1f5f9_75%)] bg-[length:20px_20px] bg-[position:0_0,0_10px,10px_-10px,-10px_0] p-4">
            {previewUrl ? (
              <div className="relative mx-auto inline-block max-w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  ref={imgRef}
                  src={previewUrl}
                  alt="OCR 预览"
                  className="max-h-[420px] max-w-full rounded-md shadow-sm"
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
                  }}
                />
                {showBoxes && words.length > 0 && imgSize.w > 0 && (
                  <svg
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    viewBox={`0 0 ${imgSize.w} ${imgSize.h}`}
                    preserveAspectRatio="xMidYMid meet"
                  >
                    {words.map((w, i) => (
                      <rect
                        key={`${w.text}-${i}`}
                        x={w.bbox.x0}
                        y={w.bbox.y0}
                        width={Math.max(1, w.bbox.x1 - w.bbox.x0)}
                        height={Math.max(1, w.bbox.y1 - w.bbox.y0)}
                        fill="rgba(14,165,233,0.12)"
                        stroke="rgba(3,105,161,0.85)"
                        strokeWidth={Math.max(1, imgSize.w / 700)}
                      />
                    ))}
                  </svg>
                )}
              </div>
            ) : (
              <p className="py-24 text-center text-slate-500">
                将图片拖到此处，或点击「选择文件」
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 px-4 py-2 text-xs text-slate-500">
            <span className="font-mono">{sourceLabel}</span>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={showBoxes}
                onChange={(e) => setShowBoxes(e.target.checked)}
                className="rounded border-slate-300"
              />
              显示词级框
            </label>
          </div>

          {busy && (
            <div className="border-t border-sky-200 bg-sky-50/90 px-4 py-3">
              <div className="mb-1.5 flex justify-between text-xs text-sky-900">
                <span>{status ? statusLabel(status) : "处理中"}</span>
                <span className="font-mono">{progress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-sky-100">
                <div
                  className="h-full rounded-full bg-sky-600 transition-[width] duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
        </section>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </p>
        )}

        {text != null && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-semibold tracking-tight">识别结果</h2>
              <p className="font-mono text-xs text-slate-500">
                {confidence != null && (
                  <span>confidence {confidence.toFixed(1)} · </span>
                )}
                {words.length} words
                {elapsedMs != null && <span> · {elapsedMs} ms</span>}
              </p>
            </div>
            <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white/90 p-5 font-mono text-sm leading-relaxed text-slate-800">
              {text}
            </pre>
          </section>
        )}

        <p className="text-xs leading-relaxed text-slate-500">
          语言包首次下载可能较慢，之后会缓存在浏览器中。示例图来自{" "}
          <a
            href="https://tesseract.projectnaptha.com/"
            className="underline"
            target="_blank"
            rel="noopener noreferrer"
          >
            tesseract.projectnaptha.com
          </a>
          。
        </p>
      </main>
    </div>
  );
}
