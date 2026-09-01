import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VIDEO = join(process.cwd(), "data", "output", "zhihu-record.mp4");

export async function GET() {
  if (typeof Bun === "undefined") {
    return NextResponse.json({ ok: false, error: "需要 Bun" }, { status: 500 });
  }
  const file = Bun.file(VIDEO);
  if (!(await file.exists())) {
    return NextResponse.json(
      { ok: false, error: "尚无录像，请先抓取。" },
      { status: 404 },
    );
  }
  return new Response(file, {
    headers: {
      "Content-Type": "video/mp4",
      "Cache-Control": "no-store",
    },
  });
}
