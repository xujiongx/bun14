import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OUT = join(process.cwd(), "data", "output", "page.png");

/** Serve the PNG written by /api/webview/demo */
export async function GET() {
  if (typeof Bun === "undefined") {
    return NextResponse.json(
      { ok: false, error: "Run with Bun: bun --bun next dev" },
      { status: 500 },
    );
  }

  const file = Bun.file(OUT);
  if (!(await file.exists())) {
    return NextResponse.json(
      { ok: false, error: "page.png not found. Call /api/webview/demo first." },
      { status: 404 },
    );
  }

  return new Response(file, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "no-store",
    },
  });
}
