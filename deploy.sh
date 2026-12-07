#!/usr/bin/env bash
# 一条命令完成部署：拉代码 → 装依赖 → 构建前后端 → 记录版本 → 重启 → 自检
# 任何一步失败都会立刻停下，不会出现「构建失败但服务被重启了」的假成功
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/event-plan}"
APP_NAME="${APP_NAME:-event-plan}"

cd "$APP_DIR"

echo "▶ 1/6 拉取代码"
git pull --ff-only

echo "▶ 2/6 安装依赖"
# package.json 没变化时这一步几秒内结束；有变化才会真正下载
(cd server && npm i --no-audit --no-fund)
(cd web && npm i --no-audit --no-fund)

echo "▶ 3/6 构建前端（先备份上一版，出问题可秒回滚）"
# 留下上一版产物：新版本若白屏/样式崩，把 dist.bak 换回来重启即可
rm -rf web/dist.bak
if [ -d web/dist ]; then cp -r web/dist web/dist.bak; fi
(cd web && npm run build-only)

echo "▶ 4/6 构建后端"
(cd server && npm run build)

echo "▶ 5/6 记录版本并重启"
git rev-parse --short HEAD > server/.version

# 首次部署时 pm2 里还没有这个进程，给个明确提示而不是让它报一堆错
if ! pm2 describe "$APP_NAME" >/dev/null 2>&1; then
  echo "❌ pm2 里没有名为 $APP_NAME 的进程"
  echo "   首次部署请先执行：pm2 start server/dist/app.js --name $APP_NAME"
  exit 1
fi
pm2 restart "$APP_NAME" --update-env

# 端口以 server/.env 为准：线上实际跑在 8080，写死 3000 会误判成「服务没起来」
if [ -z "${PORT:-}" ] && [ -f server/.env ]; then
  PORT="$(grep -E '^[[:space:]]*PORT[[:space:]]*=' server/.env | tail -1 | cut -d= -f2 | tr -d ' \r\n' || true)"
fi
PORT="${PORT:-3000}"

echo "▶ 6/6 自检（端口 ${PORT}）"
state=""
for i in $(seq 1 10); do
  # 不用 -f：数据库不通时接口返回 503，那也是「进程活着」的证据
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 "http://127.0.0.1:${PORT}/api/health" || true)"
  case "$code" in
    200) state="ok"; break ;;
    503) state="db-down"; break ;;
    *) echo "  等待服务就绪…（${i}/10，当前：${code:-无响应}）"; sleep 1 ;;
  esac
done

case "$state" in
  ok)
    curl -s "http://127.0.0.1:${PORT}/api/health"; echo
    echo "✅ 部署完成 $(cat server/.version)  $(date '+%F %T')"
    ;;
  db-down)
    curl -s "http://127.0.0.1:${PORT}/api/health"; echo
    echo "⚠ 服务已在 ${PORT} 监听，但数据库不通"
    echo "  检查 server/.env 的 DATABASE_URL，以及 MySQL 状态：systemctl status mysql"
    exit 1
    ;;
  *)
    echo "❌ ${PORT} 端口 10 秒内无响应"
    echo "  查日志：pm2 logs $APP_NAME --lines 50"
    echo "  若端口不是 ${PORT}，在 server/.env 里补一行 PORT=实际端口"
    exit 1
    ;;
esac
