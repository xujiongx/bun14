import { join } from "node:path";

export type CronTick = {
  at: string;
  cron: string;
  n: number;
};

type CronJobHandle = {
  cron: string;
  stop: () => CronJobHandle;
  unref: () => CronJobHandle;
  ref: () => CronJobHandle;
};

type Store = {
  job: CronJobHandle | null;
  ticks: CronTick[];
  startedAt: string | null;
};

const LOG = join(process.cwd(), "data", "output", "cron-inprocess-log.jsonl");
const MAX_TICKS = 40;

const g = globalThis as typeof globalThis & { __bun14Cron?: Store };

function store(): Store {
  if (!g.__bun14Cron) {
    g.__bun14Cron = { job: null, ticks: [], startedAt: null };
  }
  return g.__bun14Cron;
}

async function appendTick(tick: CronTick) {
  const s = store();
  s.ticks = [...s.ticks, tick].slice(-MAX_TICKS);
  const prev = (await Bun.file(LOG).exists()) ? await Bun.file(LOG).text() : "";
  await Bun.write(LOG, `${prev}${JSON.stringify(tick)}\n`);
}

export function getInProcessStatus() {
  const s = store();
  return {
    running: s.job != null,
    cron: s.job?.cron ?? null,
    startedAt: s.startedAt,
    ticks: s.ticks,
    logPath: "data/output/cron-inprocess-log.jsonl",
  };
}

/** Demo: in-process cron (no OS crontab). Every minute for playground feedback. */
export function startInProcessJob(expression = "* * * * *") {
  if (typeof Bun === "undefined" || typeof Bun.cron !== "function") {
    throw new Error("Bun.cron 不可用。请使用 bun --bun next dev 启动。");
  }

  const s = store();
  if (s.job) {
    return getInProcessStatus();
  }

  let n = 0;
  const job = Bun.cron(expression, async function (this: CronJobHandle) {
    n += 1;
    await appendTick({
      at: new Date().toISOString(),
      cron: this.cron,
      n,
    });
  }) as CronJobHandle;

  // Keep Next.js server alive while job is scheduled.
  job.ref();
  s.job = job;
  s.startedAt = new Date().toISOString();
  s.ticks = [];
  return getInProcessStatus();
}

export function stopInProcessJob() {
  const s = store();
  if (s.job) {
    s.job.stop();
    s.job = null;
    s.startedAt = null;
  }
  return getInProcessStatus();
}

export function parseUpcoming(expression: string, count = 5, tz?: string) {
  if (typeof Bun === "undefined" || typeof Bun.cron?.parse !== "function") {
    throw new Error("Bun.cron 不可用。请使用 bun --bun next dev 启动。");
  }

  const times: string[] = [];
  let cursor: Date | number = Date.now();
  for (let i = 0; i < count; i++) {
    const next = Bun.cron.parse(
      expression,
      cursor,
      tz ? { tz } : undefined,
    );
    if (!next) break;
    times.push(next.toISOString());
    cursor = next;
  }
  return times;
}
