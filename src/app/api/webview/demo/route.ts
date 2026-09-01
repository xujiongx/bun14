import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const OUT = join(process.cwd(), "data", "output", "page.png");

function bunUnavailable() {
  return NextResponse.json(
    {
      ok: false,
      error: "Bun.WebView is unavailable. Start with: bun --bun next dev",
    },
    { status: 500 },
  );
}

/**
 * Demo from Bun docs:
 * await using view = new Bun.WebView({ width: 800, height: 600 });
 * await view.navigate("https://bun.sh");
 * await view.click("a[href='/docs']");
 * const title = await view.evaluate("document.title");
 * await Bun.write("page.png", await view.screenshot());
 */
export async function GET() {
  if (typeof Bun === "undefined" || typeof Bun.WebView !== "function") {
    return bunUnavailable();
  }

  const started = performance.now();

  try {
    await using view = new Bun.WebView({ width: 800, height: 600 });

    await view.navigate("https://bun.sh");
    const homeTitle = await view.evaluate("document.title");

    await view.click("a[href='/docs']");
    // SPA / soft nav: wait until title changes (or timeout)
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
    return NextResponse.json(
      {
        ok: false,
        error: e instanceof Error ? e.message : String(e),
        elapsedMs: Math.round(performance.now() - started),
      },
      { status: 500 },
    );
  }
}
