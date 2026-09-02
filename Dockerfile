# Bun 1.4 + Next.js + Chromium
# 避开 oven/bun + 易挂的 Docker Hub / deb.debian.org：DaoCloud 基础镜像 + 阿里云 apt + GitHub Bun
# syntax=docker/dockerfile:1

ARG BUN_VERSION=1.4.0
# 海外可覆盖：BASE_IMAGE=debian:bookworm-slim APT_MIRROR=deb.debian.org
ARG BASE_IMAGE=docker.m.daocloud.io/library/debian:bookworm-slim
# 大包（chromium）偶发断连时可换：mirrors.aliyun.com / mirrors.ustc.edu.cn
ARG APT_MIRROR=mirrors.tuna.tsinghua.edu.cn

FROM ${BASE_IMAGE} AS bun-base
ARG BUN_VERSION
ARG TARGETARCH
ARG APT_MIRROR
ENV DEBIAN_FRONTEND=noninteractive

# 切换 Debian apt 源（bookworm 使用 debian.sources；先用 http 避免缺 ca-certificates）
RUN set -eux; \
  printf '%s\n' \
    'Acquire::Retries "8";' \
    'Acquire::http::Timeout "180";' \
    'Acquire::https::Timeout "180";' \
    'Acquire::http::Pipeline-Depth "0";' \
    > /etc/apt/apt.conf.d/80-retries; \
  if [ -f /etc/apt/sources.list.d/debian.sources ]; then \
    sed -i \
      -e "s|http://deb.debian.org|http://${APT_MIRROR}|g" \
      -e "s|https://deb.debian.org|http://${APT_MIRROR}|g" \
      -e "s|http://security.debian.org|http://${APT_MIRROR}|g" \
      -e "s|https://security.debian.org|http://${APT_MIRROR}|g" \
      /etc/apt/sources.list.d/debian.sources; \
  fi; \
  if [ -f /etc/apt/sources.list ]; then \
    sed -i \
      -e "s|deb.debian.org|${APT_MIRROR}|g" \
      -e "s|security.debian.org|${APT_MIRROR}|g" \
      /etc/apt/sources.list; \
  fi; \
  apt-get update; \
  apt-get install -y --no-install-recommends ca-certificates curl unzip; \
  rm -rf /var/lib/apt/lists/*; \
  case "${TARGETARCH}" in \
    amd64) BUN_ARCH=x64 ;; \
    arm64) BUN_ARCH=aarch64 ;; \
    *) echo "unsupported arch: ${TARGETARCH}" >&2; exit 1 ;; \
  esac; \
  curl -fsSL \
    "https://github.com/oven-sh/bun/releases/download/bun-v${BUN_VERSION}/bun-linux-${BUN_ARCH}.zip" \
    -o /tmp/bun.zip; \
  unzip -q /tmp/bun.zip -d /tmp; \
  install -m 755 "/tmp/bun-linux-${BUN_ARCH}/bun" /usr/local/bin/bun; \
  rm -rf /tmp/bun.zip "/tmp/bun-linux-${BUN_ARCH}"; \
  bun --version

FROM bun-base AS deps
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM bun-base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run build

FROM bun-base AS runner
ARG APT_MIRROR=mirrors.tuna.tsinghua.edu.cn
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    BUN_CHROME_PATH=/usr/bin/chromium \
    BUN_CHROME_ARGS=--no-sandbox,--disable-dev-shm-usage,--disable-gpu,--headless=new \
    BUN_CHROME_NO_SANDBOX=1 \
    DEBIAN_FRONTEND=noninteractive

# Chromium 包很大，镜像源偶发断连：加重试 + 文泉驿字体（远小于 fonts-noto-cjk）
RUN set -eux; \
  printf '%s\n' \
    'Acquire::Retries "8";' \
    'Acquire::http::Timeout "180";' \
    'Acquire::https::Timeout "180";' \
    'Acquire::http::Pipeline-Depth "0";' \
    > /etc/apt/apt.conf.d/80-retries; \
  if [ -f /etc/apt/sources.list.d/debian.sources ]; then \
    sed -i \
      -e "s|http://deb.debian.org|http://${APT_MIRROR}|g" \
      -e "s|https://deb.debian.org|http://${APT_MIRROR}|g" \
      -e "s|http://security.debian.org|http://${APT_MIRROR}|g" \
      -e "s|https://security.debian.org|http://${APT_MIRROR}|g" \
      /etc/apt/sources.list.d/debian.sources; \
  fi; \
  apt-get update; \
  n=0; \
  until apt-get install -y --no-install-recommends \
      chromium \
      fonts-wqy-zenhei \
      fonts-liberation \
      ca-certificates \
      ffmpeg \
      procps \
      tini; do \
    n=$((n + 1)); \
    if [ "$n" -ge 5 ]; then exit 1; fi; \
    echo "apt install failed, retry ${n}/5 ..."; \
    sleep $((n * 20)); \
    apt-get update || true; \
  done; \
  rm -rf /var/lib/apt/lists/*; \
  groupadd --system --gid 1001 bunjs; \
  useradd --system --uid 1001 --gid bunjs --home-dir /app --shell /usr/sbin/nologin bunjs; \
  mkdir -p /app/data/output /app/data/chrome-profile; \
  chown -R bunjs:bunjs /app

COPY --from=builder --chown=bunjs:bunjs /app/package.json ./
COPY --from=builder --chown=bunjs:bunjs /app/bun.lock ./
COPY --from=builder --chown=bunjs:bunjs /app/node_modules ./node_modules
COPY --from=builder --chown=bunjs:bunjs /app/.next ./.next
COPY --from=builder --chown=bunjs:bunjs /app/public ./public
COPY --from=builder --chown=bunjs:bunjs /app/scripts ./scripts
COPY --from=builder --chown=bunjs:bunjs /app/src ./src
COPY --from=builder --chown=bunjs:bunjs /app/next.config.ts ./
COPY --from=builder --chown=bunjs:bunjs /app/tsconfig.json ./

USER bunjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["tini", "--"]
CMD ["bun", "--bun", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
