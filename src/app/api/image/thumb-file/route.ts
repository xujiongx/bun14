import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const THUMB = join(process.cwd(), "data", "output", "thumb.webp");

/** Serve the WebP written by /api/image/process */
export async function GET() {
  if (typeof Bun === "undefined") {
    return NextResponse.json(
      { ok: false, error: "Run with Bun: bun --bun next dev" },
      { status: 500 },
    );
  }

  const file = Bun.file(THUMB);
  if (!(await file.exists())) {
    return NextResponse.json(
      { ok: false, error: "thumb.webp not found. Call /api/image/process first." },
      { status: 404 },
    );
  }

  return new Response(file, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "no-store",
    },
  });
}
