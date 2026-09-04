import Link from "next/link";

const demos = [
  {
    href: "/image",
    title: "Bun.Image",
    since: "v1.3.14 · v1.4.0",
    blurb:
      "零依赖图片处理管线：缩放、旋转、WebP/JPEG 编码，并可直接写入 Response。",
    accent: "border-emerald-700/25 hover:border-emerald-700/50",
    tag: "text-emerald-800 bg-emerald-50",
  },
  {
    href: "/webview",
    title: "Bun.WebView",
    since: "v1.3.12 · v1.4.0",
    blurb:
      "内置无头浏览器自动化，无需 Puppeteer：导航、点击、执行脚本、截图。",
    accent: "border-sky-700/25 hover:border-sky-700/50",
    tag: "text-sky-800 bg-sky-50",
  },
  {
    href: "/markdown",
    title: "Bun.markdown",
    since: "v1.3.8 · v1.4.0",
    blurb:
      "内置 Markdown 解析器：html()、render() 回调，以及可替换组件的 react()。",
    accent: "border-violet-700/25 hover:border-violet-700/50",
    tag: "text-violet-800 bg-violet-50",
  },
  {
    href: "/cron",
    title: "Bun.cron",
    since: "v1.3.11 · v1.4.0",
    blurb:
      "解析 cron、进程内定时回调，以及向操作系统注册计划任务（launchd / crontab）。",
    accent: "border-amber-700/25 hover:border-amber-700/50",
    tag: "text-amber-900 bg-amber-50",
  },
  {
    href: "/terminal",
    title: "Bun.Terminal",
    since: "v1.3.5 · v1.4.0",
    blurb:
      "内置伪终端（PTY），无需 node-pty：驱动 bash，写入输入并读取彩色输出。",
    accent: "border-teal-700/25 hover:border-teal-700/50",
    tag: "text-teal-900 bg-teal-50",
  },
  {
    href: "/zhihu",
    title: "知乎综合速览",
    since: "WebView · Chrome",
    blurb:
      "附加本机 Chrome 登录态，抓取推荐 / 热榜 / 专栏 / 圈子各 Top 10，合并为带摘要的 Markdown 文档。",
    accent: "border-red-700/25 hover:border-red-700/50",
    tag: "text-red-800 bg-red-50",
  },
  {
    href: "/ocr",
    title: "OCR 文字识别",
    since: "Tesseract.js",
    blurb:
      "浏览器端多语言 OCR：拖入图片或加载英 / 中 / 俄示例，实时进度与词级框标注。",
    accent: "border-sky-700/25 hover:border-sky-700/50",
    tag: "text-sky-800 bg-sky-50",
  },
] as const;

export default function Home() {
  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#eef2ff_0%,_#f8fafc_40%,_#f1f5f9_100%)] text-slate-900">
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-6 py-16 sm:px-10">
        <header className="space-y-3">
          <p className="font-mono text-xs tracking-[0.2em] text-indigo-800/70 uppercase">
            Bun 1.4 · Next.js 演示
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            内置 API 演示
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-slate-600">
            请使用{" "}
            <code className="rounded bg-slate-900/5 px-1.5 py-0.5 font-mono text-sm">
              bun --bun next dev
            </code>{" "}
            启动，这样路由与服务端组件才能调用 Bun API。向下滚动，内容会从沙粒中重新聚合成形。
          </p>
        </header>

        <ul className="flex flex-col gap-3">
          {demos.map((demo) => (
            <li key={demo.href}>
              <Link
                href={demo.href}
                className={`block rounded-xl border bg-white/80 px-5 py-5 transition ${demo.accent}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-semibold tracking-tight">
                    {demo.title}
                  </h2>
                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[11px] ${demo.tag}`}
                  >
                    {demo.since}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {demo.blurb}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
