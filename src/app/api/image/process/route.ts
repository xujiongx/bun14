import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PHOTO = join(process.cwd(), "public", "photo.jpg");
const THUMB = join(process.cwd(), "data", "output", "thumb.webp");

/**
 * Demo: Bun.file(...).image().resize().rotate().webp().write(...)
 */
export async function GET() {
  if (typeof Bun === "undefined" || typeof Bun.Image !== "function") {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Bun.Image is unavailable. Start the app with: bun --bun next dev",
      },
      { status: 500 },
    );
  }

  const source = Bun.file(PHOTO);
  if (!(await source.exists())) {
    return NextResponse.json(
      { ok: false, error: `Missing source image: ${PHOTO}` },
      { status: 404 },
    );
  }

  const started = performance.now();
  const meta = await source.image().metadata();

  const bytesWritten = await Bun.file(PHOTO)
    .image()
    .resize(1024, 1024, { fit: "inside" })
    .rotate(90)
    .webp({ quality: 85 })
    .write(THUMB);

  const elapsedMs = Math.round(performance.now() - started);
  const thumb = Bun.file(THUMB);
  const outMeta = await thumb.image().metadata();

  return NextResponse.json({
    ok: true,
    elapsedMs,
    bytesWritten,
    source: {
      path: "public/photo.jpg",
      width: meta.width,
      height: meta.height,
      format: meta.format,
      size: source.size,
    },
    output: {
      path: "data/output/thumb.webp",
      url: `/api/image/thumb-file?t=${Date.now()}`,
      width: outMeta.width,
      height: outMeta.height,
      format: outMeta.format,
      size: thumb.size,
    },
    snippet: `await Bun.file("photo.jpg")
  .image()
  .resize(1024, 1024, { fit: "inside" })
  .rotate(90)
  .webp({ quality: 85 })
  .write("thumb.webp");`,
  });
}
