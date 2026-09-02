# Docker 部署说明

用 Docker 在 **VPS / 本机 / 任意常驻 Linux 机器** 上跑 bun14。镜像内含 **Bun 1.4、Chromium、ffmpeg**，可在容器里使用 WebView、Terminal，以及知乎的 **profile（容器内浏览器）** 模式。

> Vercel 等 Serverless **仍无法**提供桌面 Chrome / PTY；需要 WebView / 知乎 / Terminal 时请用本 Docker 方案，而不是 Vercel。

## 前置条件

- Docker 20+（推荐 Docker Desktop 或 Linux 上的 Docker Engine）
- Docker Compose v2（`docker compose`）

## 快速开始

```bash
# 赋予脚本执行权限（首次）
chmod +x scripts/docker-deploy.sh

# 构建并后台启动（默认 http://127.0.0.1:3001）
./scripts/docker-deploy.sh

# 或指定宿主机端口
PORT=8080 ./scripts/docker-deploy.sh up
```

等价手动命令：

```bash
docker compose up -d --build
```

打开浏览器访问：`http://服务器IP:3001`

## 脚本命令

| 命令 | 作用 |
|------|------|
| `./scripts/docker-deploy.sh` / `up` | 构建并启动 |
| `build` | 仅构建镜像 |
| `down` | 停止并删除容器 |
| `logs` | 跟踪日志 |
| `restart` | 重启 |
| `status` | 查看状态 |
| `shell` | 进入容器 |

## 各演示在容器中的能力

| 功能 | Docker | 说明 |
|------|--------|------|
| Bun.Image / Markdown / 首页 | ✅ | 开箱即用 |
| Bun.WebView | ✅ | 使用镜像内 Chromium（无头） |
| Bun.Terminal | ✅ | 容器内 PTY 一般可用 |
| Bun.cron（进程内） | ✅ | 可用 |
| Bun.cron（写宿主 OS 计划任务） | ❌ | 改的是容器内系统，不是宿主机 |
| 知乎 **profile** | ⚠️ | 容器内独立 Chromium，需在该浏览器会话中登录，**不会**复用你笔记本上的 Chrome |
| 知乎 **attach 本机 Chrome** | ❌ | 调试端口在宿主机；容器默认连不到你电脑上的登录 Chrome |

知乎若要在服务器上用：启动服务后，在服务器侧用 profile 模式抓取，或自行把宿主机 Chrome 调试端口映射进容器（进阶，本文不展开）。

## 环境变量

| 变量 | 默认 | 说明 |
|------|------|------|
| `PORT` | `3001` | 宿主机映射端口（compose / 部署脚本；容器内仍为 3000） |
| `BUN_CHROME_PATH` | `/usr/bin/chromium` | Chromium 路径 |
| `BUN_CHROME_ARGS` | `--no-sandbox,--disable-dev-shm-usage,--disable-gpu,--headless=new` | 逗号分隔的额外启动参数 |
| `BUN_CHROME_USER_DATA` | `/app/data/chrome-profile` | 知乎 profile 模式用户目录 |

修改后重新 `./scripts/docker-deploy.sh up`。

## 数据持久化

`docker-compose.yml` 挂载了两个 volume：

- `bun14-output` → `/app/data/output`（截图、录像、知乎文档）
- `bun14-chrome` → `/app/data/chrome-profile`（容器内 Chrome 配置 / 登录态）

删除容器不会丢这些数据；若要清空：

```bash
docker compose down -v
```

## 常用运维

```bash
# 日志
./scripts/docker-deploy.sh logs

# 更新代码后重新发布
git pull
./scripts/docker-deploy.sh up

# 停止
./scripts/docker-deploy.sh down
```

## 防火墙 / 反向代理

- 云服务器安全组放行 `3001`（或你设置的 `PORT`）
- 生产建议前面加 Nginx / Caddy，反代到 `127.0.0.1:3001`，并配置 HTTPS

示例 Caddy：

```
demo.example.com {
  reverse_proxy 127.0.0.1:3001
}
```

## 与 Vercel 的分工建议

| 场景 | 推荐 |
|------|------|
| 只展示静态页 / Image / Markdown | Vercel |
| 要 WebView、知乎、Terminal | 本 Docker 部署到 VPS |

## 故障排查

**构建失败：`oven/bun` / `docker.mirrors.*.cn` EOF**

原因通常是 Docker Hub / 国内镜像加速器拉官方镜像失败。当前 Dockerfile 已改为：

- 基础镜像默认：`docker.m.daocloud.io/library/debian:bookworm-slim`
- Bun：从 GitHub Releases 安装官方二进制（不依赖 `oven/bun` 镜像）

重新构建：

```bash
./scripts/docker-deploy.sh up
```

海外环境可改用官方 debian：

```bash
BASE_IMAGE=debian:bookworm-slim APT_MIRROR=deb.debian.org ./scripts/docker-deploy.sh up
```

若 GitHub 下载 Bun 失败，检查网络或代理后再构建。

**构建失败：`Failed to fetch ... chromium` / apt Connection failed**

大包（Chromium）从国内源偶发断连。默认 apt 源为清华 `mirrors.tuna.tsinghua.edu.cn`，并已加重试。可换源后重试：

```bash
APT_MIRROR=mirrors.aliyun.com ./scripts/docker-deploy.sh build
# 或
APT_MIRROR=mirrors.ustc.edu.cn ./scripts/docker-deploy.sh build
```

**WebView 报 spawn Chrome**

```bash
./scripts/docker-deploy.sh shell
echo "$BUN_CHROME_PATH"
ls -l /usr/bin/chromium
```

确认镜像构建包含 `chromium` 包，且 `shm_size` 不少于 `256mb`（compose 已设 `1gb`）。

**构建失败：lockfile**

需使用 Bun 1.4（Dockerfile 默认 `BUN_VERSION=1.4.0`），与仓库 `bun.lock` 的 `lockfileVersion: 2` 一致。

**端口占用**

```bash
PORT=8080 ./scripts/docker-deploy.sh up
```

默认映射为 **宿主机 3001 → 容器 3000**。
