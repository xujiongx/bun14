#!/usr/bin/env bash
# 构建并启动 bun14 Docker 服务
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PORT="${PORT:-3001}"
ACTION="${1:-up}"

usage() {
  cat <<'EOF'
用法: ./scripts/docker-deploy.sh [命令]

命令:
  up        构建镜像并后台启动（默认）
  build     仅构建镜像
  down      停止并删除容器
  logs      跟踪日志
  restart   重启服务
  status    查看容器状态
  shell     进入容器 shell

环境变量:
  PORT      宿主机映射端口（默认 3001）

示例:
  ./scripts/docker-deploy.sh
  PORT=8080 ./scripts/docker-deploy.sh up
  ./scripts/docker-deploy.sh logs
EOF
}

need_compose() {
  if docker compose version >/dev/null 2>&1; then
    COMPOSE=(docker compose)
  elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE=(docker-compose)
  else
    echo "错误: 未找到 docker compose，请先安装 Docker Desktop / docker-compose。" >&2
    exit 1
  fi
}

need_compose

case "$ACTION" in
  -h|--help|help)
    usage
    ;;
  build)
    echo "==> 构建镜像 bun14:latest"
    "${COMPOSE[@]}" build
    echo "==> 构建完成"
    ;;
  up)
    echo "==> 构建并启动（宿主机端口 ${PORT} → 容器 3000）"
    PORT="$PORT" "${COMPOSE[@]}" up -d --build
    echo "==> 已启动: http://127.0.0.1:${PORT}"
    echo "    查看日志: ./scripts/docker-deploy.sh logs"
    ;;
  down)
    echo "==> 停止服务"
    "${COMPOSE[@]}" down
    ;;
  logs)
    "${COMPOSE[@]}" logs -f --tail=200
    ;;
  restart)
    "${COMPOSE[@]}" restart
    echo "==> 已重启"
    ;;
  status)
    "${COMPOSE[@]}" ps
    ;;
  shell)
    "${COMPOSE[@]}" exec bun14 bash || "${COMPOSE[@]}" exec bun14 sh
    ;;
  *)
    echo "未知命令: $ACTION" >&2
    usage
    exit 1
    ;;
esac
