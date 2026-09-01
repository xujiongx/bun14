import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

type ShotView = {
  screenshot: (opts?: object) => Promise<Blob>;
};

export type FrameRecorder = {
  dir: string;
  count: () => number;
  /** 排队截帧；同一时刻只会有一次 screenshot 在飞 */
  capture: (view: ShotView) => Promise<void>;
  /** 等待当前截帧结束（clearInterval 之后调用） */
  drain: () => Promise<void>;
  paths: () => string[];
  lastFramePath: () => string | null;
};

/** 抓取过程中定时截帧，供后续合成操作录像 */
export async function createFrameRecorder(
  baseDir: string,
): Promise<FrameRecorder> {
  const dir = join(baseDir, "zhihu-frames");
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  let i = 0;
  const files: string[] = [];
  let chain: Promise<void> = Promise.resolve();
  let inflight = 0;

  const capture = (view: ShotView) => {
    // 已有截帧在排队/进行时跳过，避免 "screenshot() is already pending"
    if (inflight > 0) return Promise.resolve();
    inflight += 1;
    const job = async () => {
      try {
        const shot = await view.screenshot({ format: "jpeg", quality: 70 });
        const name = `frame-${String(i).padStart(4, "0")}.jpg`;
        const path = join(dir, name);
        await Bun.write(path, shot);
        files.push(path);
        i += 1;
      } catch {
        /* 单帧失败忽略 */
      } finally {
        inflight = Math.max(0, inflight - 1);
      }
    };
    chain = chain.then(job, job);
    return chain;
  };

  return {
    dir,
    count: () => files.length,
    paths: () => [...files],
    lastFramePath: () => files[files.length - 1] ?? null,
    capture,
    drain: () => chain,
  };
}

/**
 * 用系统/项目内 ffmpeg 把 JPEG 序列压成 mp4；失败则返回 error。
 */
export async function encodeFramesToMp4(
  frameDir: string,
  outPath: string,
  fps = 2,
): Promise<
  { ok: true; path: string; bytes: number } | { ok: false; error: string }
> {
  const pattern = join(frameDir, "frame-%04d.jpg");
  const candidates = [
    process.env.FFMPEG_PATH,
    (() => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        return require("ffmpeg-static") as string;
      } catch {
        return null;
      }
    })(),
    "ffmpeg",
  ].filter(Boolean) as string[];

  let lastErr = "未找到 ffmpeg";
  for (const bin of candidates) {
    try {
      const proc = Bun.spawn(
        [
          bin,
          "-y",
          "-framerate",
          String(fps),
          "-i",
          pattern,
          "-c:v",
          "libx264",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          outPath,
        ],
        { stdout: "pipe", stderr: "pipe" },
      );
      const [stderr, code] = await Promise.all([
        new Response(proc.stderr).text(),
        proc.exited,
      ]);
      if (code === 0 && (await Bun.file(outPath).exists())) {
        return { ok: true, path: outPath, bytes: Bun.file(outPath).size };
      }
      lastErr = stderr.trim().slice(0, 400) || `ffmpeg exit ${code}`;
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e);
    }
  }
  return { ok: false, error: lastErr };
}
