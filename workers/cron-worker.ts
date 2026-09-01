import { join } from "node:path";

const LOG = join(process.cwd(), "data", "output", "cron-os-log.jsonl");

/**
 * OS-level Bun.cron worker — Cloudflare Workers Cron Triggers shape.
 * Registered via: await Bun.cron("./worker.ts", "30 2 * * MON", "weekly-report");
 */
const worker = {
  async scheduled(controller: {
    cron: string;
    type: string;
    scheduledTime: number;
  }) {
    const line =
      JSON.stringify({
        at: new Date().toISOString(),
        cron: controller.cron,
        type: controller.type,
        scheduledTime: controller.scheduledTime,
      }) + "\n";

    const prev = (await Bun.file(LOG).exists())
      ? await Bun.file(LOG).text()
      : "";
    await Bun.write(LOG, prev + line);
    console.log("[bun14 cron-worker]", line.trim());
  },
};

export default worker;
