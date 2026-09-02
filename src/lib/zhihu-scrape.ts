import { homedir } from "node:os";
import { join } from "node:path";
import { resolveChromeBinary, chromeExtraArgv } from "./chrome-runtime";

/** macOS / Linux / Windows 上 Chrome 用户数据目录（作为 --user-data-dir） */
export function chromeUserDataDir() {
  if (process.env.BUN_CHROME_USER_DATA) {
    return process.env.BUN_CHROME_USER_DATA;
  }
  const home = homedir();
  if (process.platform === "darwin") {
    return join(home, "Library/Application Support/Google/Chrome");
  }
  if (process.platform === "win32") {
    return join(home, "AppData/Local/Google/Chrome/User Data");
  }
  return join(home, ".config/google-chrome");
}

export type ZhihuItem = {
  title: string;
  excerpt: string;
  author: string;
  href: string;
  /** 热度 / 订阅数 / 圈子名等补充信息 */
  meta?: string;
};

export type ZhihuSectionId = "recommend" | "hot" | "column" | "circle";

export type ZhihuSection = {
  id: ZhihuSectionId;
  title: string;
  url: string;
  items: ZhihuItem[];
};

export const ZHIHU_SECTIONS: {
  id: ZhihuSectionId;
  title: string;
  url: string;
}[] = [
  { id: "recommend", title: "推荐", url: "https://www.zhihu.com/" },
  { id: "hot", title: "热榜", url: "https://www.zhihu.com/hot" },
  { id: "column", title: "专栏", url: "https://www.zhihu.com/column-square" },
  { id: "circle", title: "圈子", url: "https://www.zhihu.com/ring-feeds" },
];

const EXTRACT_HELPERS = `
  const abs = (href) => {
    try { return new URL(href, location.origin).href; } catch { return href || ""; }
  };
  const clean = (s) => (s || "").replace(/\\s+/g, " ").trim();
  const pick = (root, sels) => {
    for (const s of sels) {
      const el = root.querySelector(s);
      if (el && clean(el.textContent)) return clean(el.textContent);
    }
    return "";
  };
  const pageMeta = () => ({
    url: location.href,
    title: document.title,
    isSignIn: /signin|login/i.test(location.pathname + location.href),
    cookieCount: document.cookie ? document.cookie.split(";").filter(Boolean).length : 0,
    bodySample: (document.body?.innerText || "").slice(0, 400),
  });
`;

/** 推荐流（首页 Topstory） */
export const EXTRACT_RECOMMEND = `(() => {
  ${EXTRACT_HELPERS}
  const cardSels = [
    ".TopstoryItem",
    ".Card.TopstoryItem",
    ".Topstory-mainColumn .Card",
    "[data-za-detail-view-path-module='FeedItem']",
    ".List-item",
    ".ContentItem",
  ];
  let cards = [];
  for (const s of cardSels) {
    const found = [...document.querySelectorAll(s)];
    if (found.length > cards.length) cards = found;
  }
  if (cards.length < 3) {
    cards = [...document.querySelectorAll(".TopstoryItem, .ContentItem, .Card")];
  }
  const items = [];
  const seen = new Set();
  for (const card of cards) {
    if (items.length >= 10) break;
    const title =
      pick(card, [
        ".ContentItem-title a",
        ".ContentItem-title",
        "h2.ContentItem-title",
        ".QuestionItem-title a",
        "h2 a",
        "a[data-za-detail-view-element_name='Title']",
      ]) || "";
    let href = "";
    const a =
      card.querySelector(".ContentItem-title a") ||
      card.querySelector("a[href*='/question/']") ||
      card.querySelector("a[href*='/answer/']") ||
      card.querySelector("a[href*='/p/']") ||
      card.querySelector("h2 a") ||
      card.querySelector("a[data-za-detail-view-element_name='Title']");
    if (a) href = abs(a.getAttribute("href") || a.href);
    const excerpt = pick(card, [
      ".RichContent-inner",
      ".CopyrightRichText-richText",
      ".RichText",
      ".excerpt",
      ".HierarchicalSummary",
    ]).slice(0, 200);
    const author = pick(card, [
      ".AuthorInfo-name a",
      ".UserLink-link",
      ".AuthorInfo meta[itemprop='name']",
      ".UserLink",
    ]);
    if (!title || title.length < 4) continue;
    const key = href || title;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ title, excerpt, author, href, meta: "" });
  }
  if (items.length < 10) {
    for (const a of document.querySelectorAll("a[href*='/question/'], a[href*='/answer/'], a[href*='/p/']")) {
      if (items.length >= 10) break;
      const title = clean(a.textContent);
      const href = abs(a.getAttribute("href") || a.href);
      if (!title || title.length < 8 || title.length > 120) continue;
      if (seen.has(href) || seen.has(title)) continue;
      seen.add(href);
      items.push({ title, excerpt: "", author: "", href, meta: "" });
    }
  }
  return { ...pageMeta(), items };
})()`;

/** 热榜 HotItem */
export const EXTRACT_HOT = `(() => {
  ${EXTRACT_HELPERS}
  const items = [];
  const seen = new Set();
  for (const card of document.querySelectorAll(".HotItem")) {
    if (items.length >= 10) break;
    const title = pick(card, [".HotItem-title a", ".HotItem-title", "h2 a", "a"]);
    const a =
      card.querySelector(".HotItem-title a") ||
      card.querySelector("a[href*='/question/']") ||
      card.querySelector("a");
    const href = a ? abs(a.getAttribute("href") || a.href) : "";
    const excerpt = pick(card, [".HotItem-excerpt"]).slice(0, 200);
    const meta = pick(card, [".HotItem-metrics", ".HotItem-metrics--bottom"]).replace(/分享$/, "");
    if (!title || title.length < 4) continue;
    const key = href || title;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({ title, excerpt, author: "", href, meta });
  }
  return { ...pageMeta(), items };
})()`;

/** 专栏广场：优先文章卡，其次专栏卡 */
export const EXTRACT_COLUMN = `(() => {
  ${EXTRACT_HELPERS}
  const items = [];
  const seen = new Set();
  const push = (item) => {
    if (items.length >= 10) return;
    if (!item.title || item.title.length < 4) return;
    const key = item.href || item.title;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  for (const card of document.querySelectorAll(".subscrib-card")) {
    if (items.length >= 10) break;
    const articleA = card.querySelector("a[href*='/p/']");
    const columnA = card.querySelector(
      "a[href*='/column/'], a[href*='zhuanlan.zhihu.com/c_'], a.author-content",
    );
    let title = pick(card, [".article-text", ".article-content a", ".column-title"]);
    if (!title && articleA) {
      title = clean(articleA.textContent).slice(0, 80);
    }
    if (!title) title = pick(card, ["a"]);
    // 文章链接触发时，textContent 常把摘要拼进标题，截到首句
    if (title.length > 60) {
      const cut = title.search(/[。？！]|Plan-and-Act：|论文地址/);
      if (cut > 12) title = title.slice(0, cut);
      title = title.slice(0, 80);
    }
    const excerpt = pick(card, [
      ".column-des-text",
      ".column-des",
      ".article-content",
    ]).slice(0, 200);
    let author = "";
    if (columnA) {
      author = pick(card, [".column-title", ".author-content"]) ||
        clean(columnA.textContent).replace(/\\d+\\s*篇内容.*$/, "").slice(0, 40);
      // column-title 有时只有专栏名
      const colTitle = pick(card, [".column-title"]);
      if (colTitle) author = colTitle.slice(0, 40);
    }
    const href = articleA
      ? abs(articleA.getAttribute("href") || articleA.href)
      : columnA
        ? abs(columnA.getAttribute("href") || columnA.href)
        : "";
    const meta =
      pick(card, [".column-info", ".card-top"]).match(/\\d[\\d\\.万]*\\s*订阅/)?.[0] ||
      "";
    push({ title, excerpt, author, href, meta });
  }

  if (items.length < 10) {
    for (const card of document.querySelectorAll(
      ".hot-column .card, .recommend-column .card, .card.css-zkfaav",
    )) {
      if (items.length >= 10) break;
      const a = card.querySelector("a[href*='/column/'], a[href*='zhuanlan']");
      if (!a) continue;
      let title = pick(card, [".column-title", "p", "a"]);
      title = title.replace(/([\\u4e00-\\u9fff]{2,12})\\1\\d*$/, "$1");
      const href = abs(a.getAttribute("href") || a.href);
      const excerpt = pick(card, [".column-des-text", ".card-content"]).slice(0, 200);
      push({ title, excerpt, author: "", href, meta: "专栏" });
    }
  }

  if (items.length < 10) {
    for (const a of document.querySelectorAll("a[href*='/p/'], a[href*='/column/']")) {
      if (items.length >= 10) break;
      const title = clean(a.textContent);
      const href = abs(a.getAttribute("href") || a.href);
      if (!title || title.length < 8 || title.length > 100) continue;
      push({ title, excerpt: "", author: "", href, meta: "" });
    }
  }
  return { ...pageMeta(), items };
})()`;

/** 圈子动态（ring-feeds PinItem） */
export const EXTRACT_CIRCLE = `(() => {
  ${EXTRACT_HELPERS}
  const items = [];
  const seen = new Set();
  for (const card of document.querySelectorAll(".ContentItem.PinItem, .PinItem, .ContentItem")) {
    if (items.length >= 10) break;
    const text = clean(card.innerText);
    if (!text || text.length < 12) continue;
    const author = pick(card, [
      ".AuthorInfo-name a",
      ".UserLink-link",
      ".AuthorInfo-name",
      ".UserLink",
    ]);
    let ring = "";
    const ringA = [...card.querySelectorAll("a[href*='/ring/']")].find((a) => {
      const t = clean(a.textContent);
      return t && t.length < 40 && !/加入|热门|最新/.test(t);
    });
    if (ringA) ring = clean(ringA.textContent);
    if (!ring) {
      const m2 = text.match(/^(.{2,30}?)\\s+(.{1,20}?)\\s+发布了/);
      if (m2) ring = clean(m2[1]);
    }
    let body = text
      .replace(/^.*?发布了\\s*/, "")
      .replace(/^加入\\s*/, "")
      .replace(/…?阅读全文.*$/, "")
      .replace(/编辑于.*$/, "")
      .replace(/发布于.*$/, "")
      .trim();
    const title = (body.split(/[。？！\\n]/)[0] || body).slice(0, 80);
    const excerpt = body.slice(0, 200);
    const hrefA =
      card.querySelector("a[href*='/pin/']") ||
      card.querySelector("a[href*='/ring/host/']") ||
      ringA ||
      card.querySelector("a[href*='/ring/']");
    const href = hrefA ? abs(hrefA.getAttribute("href") || hrefA.href) : "";
    if (!title || title.length < 6) continue;
    const key = href || title;
    if (seen.has(key)) continue;
    seen.add(key);
    items.push({
      title,
      excerpt,
      author,
      href,
      meta: ring ? ("圈子：" + ring) : "",
    });
  }
  if (items.length < 10) {
    for (const a of document.querySelectorAll("a[href*='/ring/host/']")) {
      if (items.length >= 10) break;
      const title = clean(a.textContent).slice(0, 80);
      const href = abs(a.getAttribute("href") || a.href);
      if (!title || title.length < 4) continue;
      if (seen.has(href)) continue;
      seen.add(href);
      items.push({ title, excerpt: "", author: "", href, meta: "圈子" });
    }
  }
  return { ...pageMeta(), items };
})()`;

/** @deprecated 兼容旧脚本名 */
export const EXTRACT_SCRIPT = EXTRACT_RECOMMEND;

export const EXTRACT_BY_SECTION: Record<ZhihuSectionId, string> = {
  recommend: EXTRACT_RECOMMEND,
  hot: EXTRACT_HOT,
  column: EXTRACT_COLUMN,
  circle: EXTRACT_CIRCLE,
};

export type ExtractResult = {
  url: string;
  title: string;
  isSignIn: boolean;
  cookieCount?: number;
  bodySample: string;
  items: ZhihuItem[];
};

function escHtml(s: string) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function textToParagraphs(text: string) {
  const parts = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return "<p>（暂无正文）</p>";
  return parts.map((p) => `<p>${escHtml(p)}</p>`).join("\n");
}

function sectionBlurb(section: ZhihuSection) {
  const tops = section.items.slice(0, 3).map((i) => i.title);
  if (tops.length === 0) return `${section.title}暂无条目。`;
  if (tops.length === 1) return `${section.title}头条是「${tops[0]}」。`;
  return `${section.title}较突出的有「${tops.join("」「")}」等。`;
}

/** 根据各栏目标题生成一段可读摘要（无外部 LLM） */
export function buildDigestSummary(sections: ZhihuSection[], scrapedAt: string) {
  const counts = sections.map((s) => `${s.title} ${s.items.length} 条`).join("、");
  const lines = [`截至 ${scrapedAt}，本轮共汇总 ${counts}。`, ""];
  for (const s of sections) {
    lines.push(`- ${sectionBlurb(s)}`);
  }

  const themes: string[] = [];
  const bags = [
    [/手机|华为|小米|荣耀|涨价|数码/, "消费电子"],
    [/航|航空|亏损|经济|股市|房价|就业|体制/, "经济社会"],
    [/剧|电影|综艺|明星|娱乐|修仙|美剧/, "文娱影视"],
    [/AI|AIGC|大模型|算法|开源/, "人工智能"],
    [/婚|恋爱|相亲|女性|单身/, "婚恋社会"],
    [/教育|学习|考试|学校/, "教育成长"],
  ] as const;
  const corpus = sections.flatMap((s) => s.items.map((i) => i.title)).join("｜");
  for (const [re, label] of bags) {
    if (re.test(corpus)) themes.push(label);
  }
  lines.push("");
  if (themes.length > 0) {
    lines.push(
      `综合来看，当前讨论重心偏向「${themes.slice(0, 4).join("」「")}」；热榜与推荐相互印证的话题更值得优先阅读，专栏与圈子则补充了垂直深度与圈内视角。`,
    );
  } else {
    lines.push(
      `建议优先浏览热榜与推荐重叠的议题，再按兴趣下钻专栏长文与圈子讨论，形成「热点 → 深度 → 社群」的阅读路径。`,
    );
  }
  return lines.join("\n");
}

function summaryToHtml(summary: string) {
  const blocks = summary.split(/\n\n+/);
  return blocks
    .map((block) => {
      const lines = block.split("\n").filter((l) => l.trim());
      if (lines.every((l) => l.startsWith("- "))) {
        return (
          "<ul>" +
          lines.map((l) => `<li>${escHtml(l.slice(2))}</li>`).join("") +
          "</ul>"
        );
      }
      return lines.map((l) => `<p>${escHtml(l)}</p>`).join("\n");
    })
    .join("\n");
}

export function itemsToMarkdown(
  items: ZhihuItem[],
  meta: { pageUrl: string; scrapedAt: string },
) {
  return buildDigestMarkdown(
    [
      {
        id: "recommend",
        title: "推荐",
        url: meta.pageUrl,
        items,
      },
    ],
    meta,
  );
}

/** 统一 HTML 文档（页面直接渲染） */
export function buildDigestHtml(
  sections: ZhihuSection[],
  meta: { scrapedAt: string; pageUrl?: string },
) {
  const summary = buildDigestSummary(sections, meta.scrapedAt);
  const parts: string[] = [
    `<article class="zhihu-digest">`,
    `<h1>知乎综合速览</h1>`,
    `<ul class="meta">`,
    `<li>抓取时间：${escHtml(meta.scrapedAt)}</li>`,
    `<li>栏目：${escHtml(sections.map((s) => s.title).join(" · "))}</li>`,
  ];
  if (meta.pageUrl) {
    parts.push(
      `<li>起始页：<a href="${escHtml(meta.pageUrl)}" target="_blank" rel="noopener noreferrer">${escHtml(meta.pageUrl)}</a></li>`,
    );
  }
  parts.push(`</ul>`);
  parts.push(`<h2>摘要</h2>`);
  parts.push(summaryToHtml(summary));

  for (const section of sections) {
    parts.push(`<h2>${escHtml(section.title)}（Top ${section.items.length}）</h2>`);
    parts.push(
      `<p class="source">来源：<a href="${escHtml(section.url)}" target="_blank" rel="noopener noreferrer">${escHtml(section.url)}</a></p>`,
    );
    if (section.items.length === 0) {
      parts.push(`<p><em>（本栏暂无内容）</em></p>`);
      continue;
    }
    section.items.forEach((item, i) => {
      parts.push(`<section class="item">`);
      parts.push(`<h3>${i + 1}. ${escHtml(item.title)}</h3>`);
      parts.push(`<ul class="item-meta">`);
      if (item.author) parts.push(`<li>作者：${escHtml(item.author)}</li>`);
      if (item.meta) parts.push(`<li>备注：${escHtml(item.meta)}</li>`);
      if (item.href) {
        parts.push(
          `<li>链接：<a href="${escHtml(item.href)}" target="_blank" rel="noopener noreferrer">${escHtml(item.href)}</a></li>`,
        );
      }
      parts.push(`</ul>`);
      parts.push(`<div class="body">${textToParagraphs(item.excerpt || "")}</div>`);
      parts.push(`</section>`);
    });
  }

  parts.push(`<hr />`);
  parts.push(
    `<p class="footnote"><em>由 Bun.WebView 附加本机 Chrome 自动抓取生成；正文为各栏目列表页摘要。</em></p>`,
  );
  parts.push(`</article>`);
  return parts.join("\n");
}

/** 统一 Markdown（可选落盘） */
export function buildDigestMarkdown(
  sections: ZhihuSection[],
  meta: { scrapedAt: string; pageUrl?: string },
) {
  const summary = buildDigestSummary(sections, meta.scrapedAt);
  const lines: string[] = [
    `# 知乎综合速览`,
    "",
    `- 抓取时间：${meta.scrapedAt}`,
    `- 栏目：${sections.map((s) => s.title).join(" · ")}`,
  ];
  if (meta.pageUrl) lines.push(`- 起始页：${meta.pageUrl}`);
  lines.push("", `## 摘要`, "", summary, "");

  for (const section of sections) {
    lines.push(`## ${section.title}（Top ${section.items.length}）`);
    lines.push("");
    lines.push(`- 来源：${section.url}`);
    lines.push("");
    if (section.items.length === 0) {
      lines.push("_（本栏暂无内容）_");
      lines.push("");
      continue;
    }
    section.items.forEach((item, i) => {
      lines.push(`### ${i + 1}. ${item.title}`);
      lines.push("");
      if (item.author) lines.push(`- 作者：${item.author}`);
      if (item.meta) lines.push(`- 备注：${item.meta}`);
      if (item.href) lines.push(`- 链接：${item.href}`);
      if (item.excerpt) {
        lines.push("");
        lines.push(item.excerpt);
      }
      lines.push("");
    });
  }

  lines.push("---");
  lines.push("");
  lines.push("_由 Bun.WebView 附加本机 Chrome 自动抓取生成。_");
  lines.push("");
  return lines.join("\n");
}

async function fetchDebuggerUrl(port: string | number) {
  const res = await fetch(`http://127.0.0.1:${port}/json/version`, {
    signal: AbortSignal.timeout(1000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { webSocketDebuggerUrl?: string };
  return data.webSocketDebuggerUrl ?? null;
}

/**
 * 查找本机 Chrome 远程调试 WebSocket。
 * 新版 Chrome 开远程调试后，/json/version 可能 404，但仍可通过 DevToolsActivePort 连接。
 */
export async function resolveChromeDebuggerUrl(): Promise<{
  url: string;
  port: string;
  source: string;
} | null> {
  const ports = ["9222", "9229", "9333"];
  if (process.env.CHROME_DEBUG_PORT) {
    ports.unshift(process.env.CHROME_DEBUG_PORT);
  }

  for (const port of ports) {
    try {
      const url = await fetchDebuggerUrl(port);
      if (url) return { url, port, source: `http://127.0.0.1:${port}/json/version` };
    } catch {
      /* try next */
    }
  }

  try {
    const active = Bun.file(join(chromeUserDataDir(), "DevToolsActivePort"));
    if (await active.exists()) {
      const text = (await active.text()).trim();
      const [port, path] = text.split("\n");
      if (port && path?.startsWith("/")) {
        try {
          await fetch(`http://127.0.0.1:${port}/`, {
            signal: AbortSignal.timeout(800),
          });
        } catch {
          return null;
        }
        return {
          url: `ws://127.0.0.1:${port}${path}`,
          port,
          source: "DevToolsActivePort",
        };
      }
    }
  } catch {
    /* ignore */
  }

  return null;
}

export async function probeChromeDebugger() {
  const found = await resolveChromeDebuggerUrl();
  return {
    ok: found != null,
    ...found,
    hint: found
      ? `已检测到调试端口 ${found.port}`
      : "未检测到 Chrome 调试端口。请先完全退出 Chrome，再用带 --remote-debugging-port=9222 的命令启动（会加载你平时的登录配置）。",
  };
}

type CdpView = {
  cdp: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  resize: (width: number, height: number) => Promise<void>;
  evaluate: (script: string) => Promise<unknown>;
};

/**
 * 把当前 Chrome 窗口切到系统全屏，并把 WebView 视口拉到屏幕分辨率（录制封面一致）。
 * 须在至少一次 navigate 之后调用（CDP session 才就绪）。
 */
export async function enterFullscreen(view: CdpView) {
  try {
    await view.cdp("Page.bringToFront");
  } catch {
    /* ignore */
  }

  let windowId: number | undefined;
  try {
    const info = (await view.cdp("Target.getTargetInfo")) as {
      targetInfo?: { targetId?: string };
    };
    const targetId = info?.targetInfo?.targetId;
    const win = (await view.cdp("Browser.getWindowForTarget", {
      ...(targetId ? { targetId } : {}),
    })) as { windowId?: number };
    windowId = win?.windowId;
  } catch {
    try {
      const win = (await view.cdp("Browser.getWindowForTarget")) as {
        windowId?: number;
      };
      windowId = win?.windowId;
    } catch {
      /* ignore */
    }
  }

  if (windowId != null) {
    try {
      await view.cdp("Browser.setWindowBounds", {
        windowId,
        bounds: { windowState: "fullscreen" },
      });
    } catch {
      try {
        await view.cdp("Browser.setWindowBounds", {
          windowId,
          bounds: { windowState: "maximized" },
        });
      } catch {
        /* ignore */
      }
    }
  }

  await Bun.sleep(400);

  try {
    const size = (await view.evaluate(`({
      width: Math.max(800, screen.width | 0),
      height: Math.max(600, screen.height | 0),
    })`)) as { width: number; height: number };
    const w = Math.min(16384, Math.max(1, size.width || 1920));
    const h = Math.min(16384, Math.max(1, size.height || 1080));
    await view.resize(w, h);
  } catch {
    await view.resize(1920, 1080);
  }
}

/** 抓取结束后尽量退出全屏，避免占着用户的 Chrome */
export async function exitFullscreen(view: CdpView) {
  try {
    const info = (await view.cdp("Target.getTargetInfo")) as {
      targetInfo?: { targetId?: string };
    };
    const targetId = info?.targetInfo?.targetId;
    const win = (await view.cdp("Browser.getWindowForTarget", {
      ...(targetId ? { targetId } : {}),
    })) as { windowId?: number };
    if (win?.windowId == null) return;
    await view.cdp("Browser.setWindowBounds", {
      windowId: win.windowId,
      bounds: { windowState: "normal" },
    });
  } catch {
    /* ignore */
  }
}

/**
 * attach：必须连上已有调试端口（禁止静默开空配置 Chrome）
 * profile：用本机用户目录启动（需先退出 Chrome）
 */
export async function createChromeView(mode: "attach" | "profile") {
  const width = 1920;
  const height = 1080;
  const chromePath = await resolveChromeBinary();

  if (mode === "profile") {
    if (!chromePath) {
      throw new Error(
        "未找到 Chrome/Chromium。请安装 Google Chrome，或设置 BUN_CHROME_PATH。",
      );
    }
    return {
      view: new Bun.WebView({
        width,
        height,
        backend: {
          type: "chrome",
          url: false,
          path: chromePath,
          argv: [
            ...chromeExtraArgv(),
            `--window-size=${width},${height}`,
          ],
        },
        dataStore: { directory: chromeUserDataDir() },
      }),
      debugger: null as null,
    };
  }

  const dbg = await resolveChromeDebuggerUrl();
  if (!dbg) {
    throw new Error(
      "未连接到本机已登录的 Chrome。\n" +
        "原因：调试端口未监听时，Bun 会自己开一个「空配置」Chrome，所以你会看到登录页。\n\n" +
        "请按下面做（推荐）：\n" +
        "1. 菜单栏 Chrome → 完全退出 Google Chrome\n" +
        "2. 终端执行：\n" +
        `/Applications/Google\\ Chrome.app/Contents/MacOS/Google\\ Chrome --remote-debugging-port=9222 --start-fullscreen\n` +
        "3. 在打开的 Chrome 里确认已登录知乎\n" +
        "4. 再点「附加 Chrome」\n\n" +
        "自检：浏览器打开 http://127.0.0.1:9222/json/version 应能看到 JSON。",
    );
  }

  return {
    view: new Bun.WebView({
      width,
      height,
      backend: { type: "chrome", url: dbg.url },
    }),
    debugger: dbg,
  };
}
