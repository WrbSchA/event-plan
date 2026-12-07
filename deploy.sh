#!/usr/bin/env bash
# 一条命令完成部署：拉代码 → 构建前后端 → 记录版本 → 重启 → 自检
# 任何一步失败都会立刻停下，不会出现「构建失败但服务被重启了」的假成功
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/event-plan}"
APP_NAME="${APP_NAME:-event-plan}"
PORT="${PORT:-3000}"

cd "$APP_DIR"

echo "▶ 1/5 拉取代码"
git pull --ff-only

echo "▶ 2/5 构建前端"
(cd web && npm run build-only)

echo "▶ 3/5 构建后端"
(cd server && npm run build)

echo "▶ 4/5 记录版本并重启"
git rev-parse --short HEAD > server/.version

# 首次部署时 pm2 里还没有这个进程，给个明确提示而不是让它报一堆错
if ! pm2 describe "$APP_NAME" >/dev/null 2>&1; then
  echo "❌ pm2 里没有名为 $APP_NAME 的进程"
  echo "   首次部署请先执行：pm2 start server/dist/app.js --name $APP_NAME"
  exit 1
fi
pm2 restart "$APP_NAME" --update-env

echo "▶ 5/5 自检"
ok=0
for i in $(seq 1 8); do
  if out=$(curl -fsS "http://127.0.0.1:${PORT}/api/health" 2>/dev/null); then
    echo "  $out"
    ok=1
    break
  fi
  echo "  等待服务就绪…（${i}/8）"
  sleep 1
done

if [ "$ok" -ne 1 ]; then
  echo "❌ 服务没有在 8 秒内就绪，查日志：pm2 logs $APP_NAME --lines 50"
  exit 1
fi

echo "✅ 部署完成 $(cat server/.version)  $(date '+%F %T')"
