import { existsSync } from "node:fs";

/** Vercel / Lambda 等无浏览器的短时函数环境（不含自带 Chromium 的 Docker） */
export function isServerlessRuntime() {
  return Boolean(
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME,
  );
}

export function isDockerRuntime() {
  return (
    process.env.BUN_CHROME_NO_SANDBOX === "1" ||
    existsSync("/.dockerenv") ||
    Boolean(process.env.BUN_CHROME_ARGS)
  );
}

const CHROME_CANDIDATES = [
  process.env.BUN_CHROME_PATH,
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/snap/bin/chromium",
].filter(Boolean) as string[];

/** 解析本机 Chrome/Chromium 可执行文件路径 */
export async function resolveChromeBinary(): Promise<string | null> {
  for (const path of CHROME_CANDIDATES) {
    try {
      if (await Bun.file(path).exists()) return path;
    } catch {
      /* ignore */
    }
  }
  return null;
}

/**
 * 容器 / 无头环境额外 Chrome 参数。
 * 可通过 BUN_CHROME_ARGS 覆盖（逗号分隔）。
 */
export function chromeExtraArgv(): string[] {
  if (process.env.BUN_CHROME_ARGS) {
    return process.env.BUN_CHROME_ARGS.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (!isDockerRuntime()) return [];
  return [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
    "--headless=new",
  ];
}

/**
 * Bun.WebView（Chrome 后端）在当前环境不可用时的说明。
 * 可用则返回 null。
 */
export async function chromeWebViewBlocker(): Promise<string | null> {
  if (isServerlessRuntime()) {
    return (
      "当前部署在 Serverless（如 Vercel），没有桌面 Chrome，无法使用 Bun.WebView。\n" +
      "请使用 Docker 部署（见 docs/DOCKER.md），或在本机 bun --bun next dev。"
    );
  }
  if (typeof Bun === "undefined" || typeof Bun.WebView !== "function") {
    return "Bun.WebView 不可用。请使用 bun --bun next start/dev 启动。";
  }
  const binary = await resolveChromeBinary();
  if (!binary) {
    return (
      "未找到 Chrome/Chromium。\n" +
      "请安装 Google Chrome，或设置环境变量 BUN_CHROME_PATH；Docker 镜像请确认已安装 chromium。"
    );
  }
  return null;
}
