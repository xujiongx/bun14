import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PHOTO = join(process.cwd(), "public", "photo.jpg");

function bunUnavailable() {
  return NextResponse.json(
    {
      ok: false,
      error: "Bun.Image is unavailable. Start the app with: bun --bun next dev",
    },
    { status: 500 },
  );
}

/**
 * Demo: stream Bun.Image straight into a Response
 * return new Response(new Bun.Image(upload).resize(200).jpeg());
 */
export async function GET() {
  if (typeof Bun === "undefined" || typeof Bun.Image !== "function") {
    return bunUnavailable();
  }

  const file = Bun.file(PHOTO);
  if (!(await file.exists())) {
    return NextResponse.json(
      { ok: false, error: `Missing source image: ${PHOTO}` },
      { status: 404 },
    );
  }

  // Prefer awaiting a terminal so encode stays off the JS thread.
  const body = await new Bun.Image(file).resize(200).jpeg({ quality: 85 }).blob();
  return new Response(body, {
    headers: {
      "Content-Type": body.type || "image/jpeg",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST(request: Request) {
  if (typeof Bun === "undefined" || typeof Bun.Image !== "function") {
    return bunUnavailable();
  }

  const form = await request.formData();
  const upload = form.get("image") ?? form.get("file");

  if (!(upload instanceof Blob) || upload.size === 0) {
    return NextResponse.json(
      { ok: false, error: 'Upload a file field named "image"' },
      { status: 400 },
    );
  }

  // Bun.Image 可直接作 Response body，但 Next/TS 的 BodyInit 不含该类型，先转 Blob
  const body = await new Bun.Image(upload).resize(200).jpeg().blob();
  return new Response(body, {
    headers: {
      "Content-Type": body.type || "image/jpeg",
      "Cache-Control": "no-store",
    },
  });
}
