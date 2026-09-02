# bun14 — Bun built-in API demos

Next.js playground for Bun 1.4 APIs, running on the Bun runtime.

## Setup

```bash
bun install
bun run dev
```

Open [http://localhost:3000](http://localhost:3000). Scripts use `bun --bun next …`.

## Demos

| Route | API | What it shows |
|-------|-----|---------------|
| [/](/) | — | Demo index |
| [/image](/image) | `Bun.Image` | Resize / rotate / WebP write + stream JPEG `Response` |
| [/webview](/webview) | `Bun.WebView` | Navigate, click, evaluate, screenshot |
| [/markdown](/markdown) | `Bun.markdown` | `html()`, `render()` ANSI, `react()` overrides |
| [/cron](/cron) | `Bun.cron` | `parse()`、进程内回调、OS 级计划任务 |
| [/terminal](/terminal) | `Bun.Terminal` | PTY：`Bun.spawn` + `terminal.write` |
| [/zhihu](/zhihu) | `Bun.WebView` + Chrome | 复用 Chrome 登录态抓取知乎推荐 → Markdown |

## Stack

- Bun 1.4
- Next.js 16 (App Router)
- TypeScript + Tailwind CSS

## Docker 部署

需要 WebView / 知乎 / Terminal 时，请用 Docker（不要依赖 Vercel）：

```bash
chmod +x scripts/docker-deploy.sh
./scripts/docker-deploy.sh
```

详见 [docs/DOCKER.md](docs/DOCKER.md)。

## Vercel

静态展示与 Image / Markdown 可用；WebView、知乎、Terminal 在 Vercel 上不可用。仓库已配置 `vercel.json` 的 `bunVersion: "1.4.x"`。
