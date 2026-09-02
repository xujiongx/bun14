import { join } from "node:path";
import { NextResponse } from "next/server";
import {
  chromeExtraArgv,
  chromeWebViewBlocker,
  resolveChromeBinary,
} from "@/lib/chrome-runtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const OUT = join(process.cwd(), "data", "output", "page.png");

/**
 * Demo from Bun docs:
 * await using view = new Bun.WebView({ width: 800, height: 600 });
 * await view.navigate("https://bun.sh");
 * await view.click("a[href='/docs']");
 * const title = await view.evaluate("document.title");
 * await Bun.write("page.png", await view.screenshot());
 */
export async function GET() {
  const blocked = await chromeWebViewBlocker();
  if (blocked) {
    return NextResponse.json({ ok: false, error: blocked }, { status: 503 });
  }

  const started = performance.now();
  const chromePath = await resolveChromeBinary();

  try {
    await using view = new Bun.WebView({
      width: 800,
      height: 600,
      backend: chromePath
        ? {
            type: "chrome",
            path: chromePath,
            argv: chromeExtraArgv(),
          }
        : "chrome",
    });

    await view.navigate("https://bun.sh");
    const homeTitle = await view.evaluate("document.title");

    await view.click("a[href='/docs']");
    const deadline = Date.now() + 8000;
    let title = await view.evaluate("document.title");
    while (title === homeTitle && Date.now() < deadline) {
      await Bun.sleep(200);
      title = await view.evaluate("document.title");
    }

    const shot = await view.screenshot();
    const bytesWritten = await Bun.write(OUT, shot);
    const elapsedMs = Math.round(performance.now() - started);

    return NextResponse.json({
      ok: true,
      elapsedMs,
      title,
      url: view.url,
      homeTitle,
      bytesWritten,
      screenshot: {
        path: "data/output/page.png",
        url: `/api/webview/screenshot?t=${Date.now()}`,
        size: shot.size,
        type: shot.type || "image/png",
      },
      snippet: `await using view = new Bun.WebView({ width: 800, height: 600 });
await view.navigate("https://bun.sh");
await view.click("a[href='/docs']");
const title = await view.evaluate("document.title");
await Bun.write("page.png", await view.screenshot());`,
    });
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    const hint = /spawn Chrome|BUN_CHROME_PATH|Chrome\/Chromium/i.test(raw)
      ? `${raw}\n\n本机请安装 Google Chrome，或设置 BUN_CHROME_PATH。云端（Vercel 等）无法运行 WebView。`
      : raw;
    return NextResponse.json(
      {
        ok: false,
        error: hint,
        elapsedMs: Math.round(performance.now() - started),
      },
      { status: 500 },
    );
  }
}
