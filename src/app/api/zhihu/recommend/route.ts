import { NextResponse } from "next/server";
import { chromeWebViewBlocker } from "@/lib/chrome-runtime";
import { probeChromeDebugger } from "@/lib/zhihu-scrape";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function bunUnavailable() {
  return NextResponse.json(
    {
      ok: false,
      error: "Bun 不可用。请使用 bun --bun next dev 启动。",
      items: [],
      markdown: "",
    },
    { status: 500 },
  );
}

/**
 * 在独立 `bun` 子进程里跑 WebView 抓取。
 * Next 路由进程直连 CDP 时会出现「同端口却无登录 Cookie」的问题。
 */
async function runScrapeSubprocess(mode: "attach" | "profile") {
  const script = `${process.cwd()}/scripts/zhihu-scrape.ts`;
  const proc = Bun.spawn(["bun", script, mode], {
    cwd: process.cwd(),
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env },
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);

  const text = stdout.trim();
  if (!text) {
    throw new Error(
      stderr.trim() || `抓取子进程无输出（exit ${exitCode}）`,
    );
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(
      `无法解析抓取结果：${text.slice(0, 300)}${stderr ? `\nstderr: ${stderr.slice(0, 300)}` : ""}`,
    );
  }

  if (stderr.trim() && !data.ok) {
    data.stderr = stderr.trim().slice(0, 500);
  }

  return { data, exitCode };
}

export async function GET(request: Request) {
  if (typeof Bun === "undefined") {
    return bunUnavailable();
  }

  const blocked = await chromeWebViewBlocker();
  if (blocked) {
    return NextResponse.json(
      {
        ok: false,
        error: blocked,
        items: [],
        markdown: "",
        html: "",
      },
      { status: 503 },
    );
  }

  const url = new URL(request.url);
  if (url.searchParams.get("probe") === "1") {
    const probe = await probeChromeDebugger();
    return NextResponse.json(probe);
  }

  const mode =
    url.searchParams.get("mode") === "profile" ? "profile" : "attach";

  try {
    const { data, exitCode } = await runScrapeSubprocess(mode);
    return NextResponse.json(data, {
      status: data.ok || exitCode === 0 ? 200 : 500,
    });
  } catch (e) {
    return NextResponse.json(
      {
        ok: false,
        mode,
        error: e instanceof Error ? e.message : String(e),
        items: [],
        markdown: "",
      },
      { status: 500 },
    );
  }
}
