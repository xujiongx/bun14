import { NextResponse } from "next/server";
import {
  getInProcessStatus,
  parseUpcoming,
  startInProcessJob,
  stopInProcessJob,
} from "@/lib/cron-demo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function bunUnavailable() {
  return NextResponse.json(
    {
      ok: false,
      error: "Bun.cron 不可用。请使用 bun --bun next dev 启动。",
    },
    { status: 500 },
  );
}

/** GET ?expr=...&count=5&tz=Asia/Shanghai — Bun.cron.parse */
export async function GET(request: Request) {
  if (typeof Bun === "undefined" || typeof Bun.cron?.parse !== "function") {
    return bunUnavailable();
  }

  const url = new URL(request.url);
  const expr = url.searchParams.get("expr") ?? "*/15 * * * *";
  const count = Math.min(
    12,
    Math.max(1, Number(url.searchParams.get("count") ?? "5") || 5),
  );
  const tz = url.searchParams.get("tz") ?? undefined;

  try {
    const next = Bun.cron.parse(expr, Date.now(), tz ? { tz } : undefined);
    const upcoming = parseUpcoming(expr, count, tz);
    return NextResponse.json({
      ok: true,
      expression: expr,
      tz: tz ?? "(系统本地时区)",
      next: next?.toISOString() ?? null,
      upcoming,
      snippet: `const next = Bun.cron.parse(${JSON.stringify(expr)});`,
      status: getInProcessStatus(),
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 400 },
    );
  }
}

/** POST { action: "start"|"stop", expression?: string } — in-process Bun.cron */
export async function POST(request: Request) {
  if (typeof Bun === "undefined" || typeof Bun.cron !== "function") {
    return bunUnavailable();
  }

  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      expression?: string;
    };
    const action = body.action ?? "start";

    if (action === "stop") {
      return NextResponse.json({ ok: true, ...stopInProcessJob() });
    }

    if (action === "start") {
      const expression = body.expression ?? "* * * * *";
      return NextResponse.json({
        ok: true,
        ...startInProcessJob(expression),
        note: "进程内定时：任务不会重叠；Next 进程退出后即停止。",
      });
    }

    if (action === "status") {
      return NextResponse.json({ ok: true, ...getInProcessStatus() });
    }

    return NextResponse.json({ ok: false, error: "未知 action" }, { status: 400 });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
