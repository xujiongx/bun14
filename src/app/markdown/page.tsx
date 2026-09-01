import Link from "next/link";
import type { ReactNode } from "react";
import { bunElementToHtml } from "@/lib/bun-element-to-html";

export const dynamic = "force-dynamic";

const SAMPLE = `# 你好 **世界**

开箱即用的 GFM 特性：

| 功能   | 状态     |
|--------|----------|
| 表格   | ~~完成~~ |
| 删除线 | ~~完成~~ |
| 任务列表 | 完成   |

- [x] html()
- [x] render()
- [x] react()

更多内容见 https://bun.sh 。
`;

function bunMarkdownAvailable() {
  return typeof Bun !== "undefined" && typeof Bun.markdown?.html === "function";
}

function Strong({ children }: { children?: ReactNode }) {
  return (
    <strong className="font-semibold text-violet-900 underline decoration-violet-300">
      {children}
    </strong>
  );
}

function Pre({
  language,
  children,
}: {
  language?: string;
  children?: ReactNode;
}) {
  return (
    <pre
      data-language={language}
      className="overflow-x-auto rounded-md bg-slate-900 p-3 font-mono text-[12px] text-violet-100"
    >
      <code>{children}</code>
    </pre>
  );
}

function Anchor({
  href,
  title,
  children,
}: {
  href: string;
  title?: string;
  children?: ReactNode;
}) {
  return (
    <a
      href={href}
      title={title}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-violet-700 underline underline-offset-2"
    >
      {children}
    </a>
  );
}

export default function MarkdownPage() {
  if (!bunMarkdownAvailable()) {
    return (
      <div className="min-h-full bg-stone-50 px-6 py-14 text-stone-800">
        <p className="text-sm text-red-700">
          Bun.markdown 不可用。请使用{" "}
          <code className="font-mono">bun --bun next dev</code> 启动。
        </p>
        <Link href="/" className="mt-4 inline-block text-sm underline">
          ← 演示列表
        </Link>
      </div>
    );
  }

  const htmlHello = Bun.markdown.html("# Hello **world**");
  const htmlGfm = Bun.markdown.html(SAMPLE, { autolinks: true });

  const ansi = Bun.markdown.render("# Hello\n\n**bold**", {
    heading: (children) => `\x1b[1;4m${children}\x1b[0m\n`,
    paragraph: (children) => children + "\n",
    strong: (children) => `\x1b[1m${children}\x1b[22m`,
  });

  // Bun.markdown.react() is not Flight-safe in Next RSC — serialize to HTML first.
  const reactHtml = bunElementToHtml(
    Bun.markdown.react(
      SAMPLE,
      {
        strong: Strong,
        pre: Pre,
        a: Anchor,
      },
      { autolinks: true },
    ) as never,
  );

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_top,_#ede9fe_0%,_#fafafa_42%,_#f5f3ff_100%)] text-stone-900">
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-6 py-14 sm:px-10">
        <header className="space-y-3">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <Link
              href="/"
              className="text-stone-500 underline decoration-stone-300 underline-offset-2 hover:text-stone-800"
            >
              ← 演示列表
            </Link>
            <span className="text-stone-300">/</span>
            <span className="font-mono text-xs tracking-[0.18em] text-violet-800/80 uppercase">
              Bun.markdown
            </span>
          </div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
            Markdown 解析器演示
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-stone-600">
            内置解析器：
            <code className="font-mono text-sm">html()</code>、
            <code className="font-mono text-sm">render()</code>、
            <code className="font-mono text-sm">react()</code>
            。支持 GFM 表格、删除线、任务列表。HTML 输出未经消毒。
          </p>
        </header>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold tracking-tight">
            1. Bun.markdown.html()
          </h2>
          <pre className="overflow-x-auto rounded-lg bg-stone-900 p-4 font-mono text-[12px] leading-relaxed text-violet-100">
{`const html = Bun.markdown.html("# Hello **world**");
// ${JSON.stringify(htmlHello)}`}
          </pre>
          <div className="rounded-lg border border-violet-200/80 bg-white/80 p-4">
            <p className="mb-2 text-xs tracking-wide text-stone-500">
              渲染后的 HTML（GFM 示例）
            </p>
            <div
              className="markdown-preview space-y-3 text-sm leading-relaxed"
              dangerouslySetInnerHTML={{ __html: htmlGfm }}
            />
          </div>
          <details className="rounded-lg border border-stone-200 bg-white/60 p-3 text-sm">
            <summary className="cursor-pointer font-medium">原始 HTML 字符串</summary>
            <pre className="mt-3 overflow-x-auto font-mono text-[11px] text-stone-700">
              {htmlGfm}
            </pre>
          </details>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold tracking-tight">
            2. Bun.markdown.render() — ANSI
          </h2>
          <pre className="overflow-x-auto rounded-lg bg-stone-900 p-4 font-mono text-[12px] leading-relaxed text-violet-100">
{`const ansi = Bun.markdown.render("# Hello\\n\\n**bold**", {
  heading: (children) => \`\\x1b[1;4m\${children}\\x1b[0m\\n\`,
  paragraph: (children) => children + "\\n",
  strong: (children) => \`\\x1b[1m\${children}\\x1b[22m\`,
});`}
          </pre>
          <div className="rounded-lg border border-stone-700 bg-stone-950 p-4 font-mono text-sm text-stone-100">
            <p className="mb-2 text-xs tracking-wide text-stone-400">
              转义后的字符串（终端实际收到的内容）
            </p>
            <pre className="overflow-x-auto whitespace-pre-wrap text-[12px] text-emerald-300">
              {JSON.stringify(ansi)}
            </pre>
            <p className="mt-4 mb-2 text-xs tracking-wide text-stone-400">
              终端效果示意
            </p>
            <pre className="text-[13px] leading-relaxed">
              <span className="font-bold underline">Hello</span>
              {"\n"}
              <span className="font-bold">bold</span>
            </pre>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-xl font-semibold tracking-tight">
            3. Bun.markdown.react()
          </h2>
          <pre className="overflow-x-auto rounded-lg bg-stone-900 p-4 font-mono text-[12px] leading-relaxed text-violet-100">
{`export default function Page() {
  return Bun.markdown.react(readme, {
    strong: Strong,
    pre: Pre,
    a: Anchor,
  }, { autolinks: true });
}`}
          </pre>
          <div className="rounded-lg border border-violet-200/80 bg-white/80 p-5">
            <p className="mb-3 text-xs tracking-wide text-stone-500">
              自定义 strong / a / pre 的 react() 渲染结果
            </p>
            <div
              className="markdown-preview space-y-3 text-sm leading-relaxed"
              dangerouslySetInnerHTML={{ __html: reactHtml }}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
