import { join } from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TITLE = "bun14-demo-weekly";
const WORKER = join(process.cwd(), "workers", "cron-worker.ts");
const SCHEDULE = "30 2 * * MON";

function bunUnavailable() {
  return NextResponse.json(
    {
      ok: false,
      error: "Bun.cron 不可用。请使用 bun --bun next dev 启动。",
    },
    { status: 500 },
  );
}

/** Register OS-level job (launchd / crontab / Task Scheduler) */
export async function POST() {
  if (typeof Bun === "undefined" || typeof Bun.cron !== "function") {
    return bunUnavailable();
  }

  try {
    await Bun.cron(WORKER, SCHEDULE, TITLE);
    return NextResponse.json({
      ok: true,
      title: TITLE,
      schedule: SCHEDULE,
      worker: "workers/cron-worker.ts",
      message: "已向操作系统注册计划任务（macOS: launchd）。",
      snippet: `await Bun.cron("./worker.ts", "30 2 * * MON", "weekly-report");`,
      howToCheck:
        process.platform === "darwin"
          ? 'launchctl list | grep bun.cron'
          : process.platform === "linux"
            ? "crontab -l"
            : 'schtasks /query | findstr "bun-cron-"',
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}

/** Remove OS-level job */
export async function DELETE() {
  if (typeof Bun === "undefined" || typeof Bun.cron?.remove !== "function") {
    return bunUnavailable();
  }

  try {
    await Bun.cron.remove(TITLE);
    return NextResponse.json({
      ok: true,
      title: TITLE,
      message: "已移除操作系统计划任务。",
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
