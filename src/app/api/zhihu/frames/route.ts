import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DIR = join(process.cwd(), "data", "output", "zhihu-frames");

/** 列出帧，或 ?i=0 取单帧 JPEG */
export async function GET(request: Request) {
  if (typeof Bun === "undefined") {
    return NextResponse.json({ ok: false, error: "需要 Bun" }, { status: 500 });
  }

  const url = new URL(request.url);
  const index = url.searchParams.get("i");

  if (index != null) {
    const n = Number(index);
    if (!Number.isInteger(n) || n < 0) {
      return NextResponse.json({ ok: false, error: "非法帧号" }, { status: 400 });
    }
    const path = join(DIR, `frame-${String(n).padStart(4, "0")}.jpg`);
    const file = Bun.file(path);
    if (!(await file.exists())) {
      return NextResponse.json({ ok: false, error: "帧不存在" }, { status: 404 });
    }
    return new Response(file, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "no-store",
      },
    });
  }

  try {
    const names = (await readdir(DIR))
      .filter((n) => /^frame-\d+\.jpg$/.test(n))
      .sort();
    return NextResponse.json({
      ok: true,
      count: names.length,
      fps: 2,
      urls: names.map((_, i) => `/api/zhihu/frames?i=${i}`),
    });
  } catch {
    return NextResponse.json({ ok: true, count: 0, fps: 2, urls: [] });
  }
}
