/**
 * 独立进程抓取知乎：推荐 / 热榜 / 专栏 / 圈子（各 Top 10）→ 统一 HTML 速览。
 * 用法: bun run scripts/zhihu-scrape.ts [attach|profile]
 */
import { join } from "node:path";
import {
  buildDigestHtml,
  buildDigestMarkdown,
  createChromeView,
  enterFullscreen,
  exitFullscreen,
  EXTRACT_BY_SECTION,
  ZHIHU_SECTIONS,
  type ExtractResult,
  type ZhihuItem,
  type ZhihuSection,
} from "../src/lib/zhihu-scrape.ts";
import {
  createFrameRecorder,
  encodeFramesToMp4,
} from "../src/lib/zhihu-record.ts";

const mode = process.argv[2] === "profile" ? "profile" : "attach";
const OUT_DIR = join(import.meta.dir, "..", "data", "output");
const SHOT = join(OUT_DIR, "zhihu.png");
const VIDEO = join(OUT_DIR, "zhihu-record.mp4");
const DIGEST_HTML = join(OUT_DIR, "zhihu-digest.html");
const DIGEST_MD = join(OUT_DIR, "zhihu-digest.md");
const TARGET = 10;

type View = Awaited<ReturnType<typeof createChromeView>>["view"];

function closeView(view: { close?: () => void } | null) {
  try {
    view?.close?.();
  } catch {
    /* ignore */
  }
}

async function scrapeSection(
  view: View,
  section: (typeof ZHIHU_SECTIONS)[number],
  opts?: { scrollRounds?: number },
): Promise<{ extracted: ExtractResult | null; items: ZhihuItem[] }> {
  const script = EXTRACT_BY_SECTION[section.id];
  const merged = new Map<string, ZhihuItem>();
  let extracted: ExtractResult | null = null;

  await view.navigate(section.url);
  await Bun.sleep(2200);

  const deadline = Date.now() + 22_000;
  const maxScrolls = opts?.scrollRounds ?? 6;
  let scrolls = 0;

  while (Date.now() < deadline && merged.size < TARGET && scrolls <= maxScrolls) {
    extracted = (await view.evaluate(script)) as ExtractResult;
    if (!extracted) {
      await Bun.sleep(400);
      scrolls += 1;
      continue;
    }
    if (extracted.isSignIn) break;

    for (const item of extracted.items) {
      const key = item.href || item.title;
      if (!key || merged.has(key)) continue;
      merged.set(key, item);
      if (merged.size >= TARGET) break;
    }

    if (merged.size >= TARGET) break;

    try {
      await view.evaluate(
        `window.scrollBy(0, Math.max(700, window.innerHeight * 0.85))`,
      );
      await Bun.sleep(750);
    } catch {
      await Bun.sleep(400);
    }
    scrolls += 1;
  }

  return {
    extracted,
    items: [...merged.values()].slice(0, TARGET),
  };
}

const started = performance.now();
let view: View | null = null;

try {
  const created = await createChromeView(mode);
  view = created.view;
  const debuggerInfo = created.debugger;
  const recorder = await createFrameRecorder(OUT_DIR);

  const sections: ZhihuSection[] = [];
  let firstExtracted: ExtractResult | null = null;
  let tick: ReturnType<typeof setInterval> | null = null;

  try {
    await view.navigate(ZHIHU_SECTIONS[0]!.url);
    await enterFullscreen(view);
    await Bun.sleep(600);

    const capture = () => recorder.capture(view!);
    tick = setInterval(() => {
      void capture();
    }, 450);
    void capture();

    for (const def of ZHIHU_SECTIONS) {
      const { extracted, items } = await scrapeSection(view, def, {
        scrollRounds: def.id === "hot" ? 2 : 6,
      });
      if (!firstExtracted && extracted) firstExtracted = extracted;
      sections.push({
        id: def.id,
        title: def.title,
        url: def.url,
        items,
      });
      await Bun.sleep(300);
    }

    await Bun.sleep(500);
  } finally {
    if (tick) clearInterval(tick);
    await recorder.drain();
    try {
      await exitFullscreen(view!);
    } catch {
      /* ignore */
    }
  }

  const lastFrame = recorder.lastFramePath();
  let shotSize = 0;
  if (lastFrame && (await Bun.file(lastFrame).exists())) {
    try {
      const png = await Bun.file(lastFrame).image().png().bytes();
      await Bun.write(SHOT, png);
      shotSize = png.byteLength;
    } catch {
      const bytes = await Bun.file(lastFrame).arrayBuffer();
      await Bun.write(SHOT, bytes);
      shotSize = bytes.byteLength;
    }
  } else {
    const shot = await view.screenshot();
    await Bun.write(SHOT, shot);
    shotSize = shot.size;
  }

  const totalItems = sections.reduce((n, s) => n + s.items.length, 0);
  const items = sections.flatMap((s) => s.items);
  const frameCount = recorder.count();
  const encoded = await encodeFramesToMp4(recorder.dir, VIDEO, 3);
  const ts = Date.now();

  const scrapedAt = new Date().toLocaleString("zh-CN", { hour12: false });
  const meta = {
    scrapedAt,
    pageUrl: firstExtracted?.url ?? ZHIHU_SECTIONS[0]!.url,
  };
  const html = buildDigestHtml(sections, meta);
  const markdown = buildDigestMarkdown(sections, meta);
  await Bun.write(DIGEST_HTML, html);
  await Bun.write(DIGEST_MD, markdown);

  let hint: string | undefined;
  if (firstExtracted?.isSignIn || totalItems === 0) {
    hint =
      mode === "attach"
        ? `已连接调试端口，但抓取标签仍像未登录（cookie 约 ${firstExtracted?.cookieCount ?? 0}）。请在同一 Chrome 窗口打开 https://www.zhihu.com/ 确认能看到推荐流后再试。`
        : "仍像登录页。请先退出 Chrome 再用配置目录模式。";
  } else {
    const short = sections.filter((s) => s.items.length < TARGET);
    if (short.length > 0) {
      hint = `部分栏目未凑满 ${TARGET} 条：${short
        .map((s) => `${s.title} ${s.items.length}`)
        .join("、")}。可再试一次。`;
    }
  }

  const payload = {
    ok: totalItems > 0,
    mode,
    debugger: debuggerInfo,
    pageUrl: firstExtracted?.url,
    pageTitle: firstExtracted?.title,
    isSignIn: firstExtracted?.isSignIn,
    cookieCount: firstExtracted?.cookieCount,
    elapsedMs: Math.round(performance.now() - started),
    items,
    sections: sections.map((s) => ({
      id: s.id,
      title: s.title,
      url: s.url,
      count: s.items.length,
      items: s.items,
    })),
    html,
    markdown,
    digestPath: "data/output/zhihu-digest.html",
    hint,
    screenshot: {
      path: "data/output/zhihu.png",
      url: `/api/zhihu/screenshot?t=${ts}`,
      size: shotSize,
    },
    recording: {
      frameCount,
      fps: 3,
      framesUrl: `/api/zhihu/frames?t=${ts}`,
      videoUrl: encoded.ok ? `/api/zhihu/video?t=${ts}` : null,
      encodeError: encoded.ok ? null : encoded.error,
    },
  };

  process.stdout.write(JSON.stringify(payload));
} catch (e) {
  const message = e instanceof Error ? e.message : String(e);
  process.stdout.write(
    JSON.stringify({
      ok: false,
      mode,
      error: message,
      items: [],
      sections: [],
      html: "",
      markdown: "",
      elapsedMs: Math.round(performance.now() - started),
    }),
  );
  process.exitCode = 1;
} finally {
  closeView(view);
}
