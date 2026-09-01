import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SHOT = join(process.cwd(), "data", "output", "zhihu.png");

export async function GET() {
  if (typeof Bun === "undefined") {
    return NextResponse.json(
      { ok: false, error: "请使用 bun --bun next dev" },
      { status: 500 },
    );
  }
  const file = Bun.file(SHOT);
  if (!(await file.exists())) {
    return NextResponse.json(
      { ok: false, error: "尚无截图，请先运行抓取。" },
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
