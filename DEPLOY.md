# 拾光 · 阿里云部署手册

> 目标：一台 ECS（Ubuntu 22.04/24.04）+ MySQL + Node 22 + nginx + pm2，
> 通过域名 + HTTPS 访问。单台机器足够，日访问几百人不需要负载均衡。

架构：

```
浏览器 ──HTTPS──> nginx :443
                    ├── /            → /var/www/event-plan（前端静态产物）
                    └── /api/*       → 127.0.0.1:3000（Node/Express）
                                         └── Prisma → MySQL 127.0.0.1:3306
```

---

## 一、代码前置工作（上线前必须做，共 5 项）

### 1. Cookie 的 secure 开关（最关键，不做会「登录成功但一刷新就掉」）

现在 `server/src/lib/jwt.ts` 里是写死的：

```ts
secure: false,   // 本地是 http，必须 false；上线换 https 后改 true
```

`.env` 里其实已经有 `COOKIE_SECURE` 这个键，但代码没读它。改成：

```ts
export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  // ★ 必须读环境变量：写死 true 时本地 http 登录会失效，
  //   写死 false 时上线后 cookie 会跟着明文 HTTP 走，等于没有传输保护
  secure: process.env.COOKIE_SECURE === 'true',
  path: '/',
  maxAge: SEVEN_DAYS * 1000,
}
```

- 本地 `.env`：`COOKIE_SECURE=false`
- 服务器 `.env`：`COOKIE_SECURE=true`（**前提是域名和 HTTPS 已经配好**，否则登录会一直失败）

### 2. 生产环境变量（服务器上新建 `server/.env`，不要提交进仓库）

```ini
PORT=3000
DATABASE_URL="mysql://eventplan:密码@127.0.0.1:3306/event_plan"
JWT_SECRET=用下面命令生成
COOKIE_SECURE=true
TZ=Asia/Shanghai
```

生成密钥（不要复用本地那个）：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

密码里如果有 `@ : / #` 等字符，必须 URL 编码（比如 `@` 写成 `%40`），否则
Prisma 会把 DATABASE_URL 解析错。

### 3. 时区

项目里判断「今天」用的是东八区。服务器默认是 UTC，**不设时区会出现「晚上 8 点后记的事件落到第二天」**。

```bash
sudo timedatectl set-timezone Asia/Shanghai
timedatectl   # 确认输出里是 Asia/Shanghai
```

### 4. 确认构建产物路径（一般不用改，验收时核对）

- 前端 `npm run build` → `web/dist`
- 后端 `npm run build` → `server/dist`
- `server/src/app.ts` 会自动托管 `../../web/dist`，所以本地 `npm start` 就能一个端口看全站

### 5. 提交前自检

```bash
cd web && npm run build        # 有类型错误会直接失败（vue-tsc）
cd ../server && npm run build  # 同上（tsc）
```

两个都过，再上传。构建产物 `dist/` 和 `.env` 都已在 `.gitignore` 里，不会误传。

---

## 二、阿里云资源准备

| 项目 | 选型 | 说明 |
|---|---|---|
| ECS | 2 核 2G，Ubuntu 22.04 | 学生机/轻量应用服务器都行，1 核 2G 也够 |
| 系统盘 | 40G 高效云盘 | 代码 + 依赖约 1.5G，其余给日志和备份 |
| 带宽 | 3–5 Mbps 按量 | 个人站足够 |
| 数据库 | ECS 自建 MySQL 8 | 省钱；想省心可用 RDS 基础版 |
| 域名 | 任意 | **国内 ECS 绑域名必须备案**，否则 80 端口会被拦；不想备案就用中国香港节点 |

**安全组只开三个端口**：

| 端口 | 用途 |
|---|---|
| 22 | SSH（建议限制来源 IP） |
| 80 | HTTP（跳转 HTTPS + 证书续签用） |
| 443 | HTTPS |

**3000 和 3306 一定不要对公网开放**，Node 和 MySQL 都只监听 127.0.0.1。

---

## 三、服务器初始化

```bash
# 1. 基础工具
sudo apt update && sudo apt install -y curl git nginx mysql-server

# 2. Node 22（项目 web/package.json 要求 ^22.18 或 >=24.12）
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v && npm -v

# 3. pm2（进程守护）
sudo npm i -g pm2

# 4. 时区
sudo timedatectl set-timezone Asia/Shanghai

# 5. 目录
sudo mkdir -p /opt/event-plan /var/www/event-plan
sudo chown -R $USER:$USER /opt/event-plan /var/www/event-plan
```

### MySQL 建库建用户

```bash
sudo mysql -u root

CREATE DATABASE event_plan CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'eventplan'@'127.0.0.1' IDENTIFIED BY '换成你的强密码';
GRANT ALL PRIVILEGES ON event_plan.* TO 'eventplan'@'127.0.0.1';
FLUSH PRIVILEGES;
EXIT;
```

`utf8mb4` 不能省：昵称里有 emoji 时 `utf8` 会直接插入失败。

---

## 四、部署后端

```bash
cd /opt/event-plan
git clone <你的仓库地址> .        # 或先本地 rsync/scp 上传

cd server

# 1. 装依赖（★ 不要加 --omit=dev，Prisma CLI 在 devDependencies 里）
npm ci

# 2. 生成 Prisma Client
npx prisma generate

# 3. 建表（生产环境用 migrate deploy，不要用 migrate dev）
npx prisma migrate deploy

# 4. 编译
npm run build

# 5. 写 .env（内容见「一、2」）
nano .env
chmod 600 .env

# 6. 先手工跑一次，确认真能起来
node dist/app.js
# 另开一个终端：curl http://127.0.0.1:3000/api/health  →  {"ok":true,...}
# 确认无误后 Ctrl+C
```

### 用 pm2 守护

```bash
cd /opt/event-plan/server
pm2 start dist/app.js --name event-plan --time
pm2 save
pm2 startup      # 按提示复制粘贴它输出的那行 sudo 命令，实现开机自启
```

常用命令：

```bash
pm2 logs event-plan --lines 100   # 看日志
pm2 restart event-plan            # 改完代码后重启
pm2 status
```

> 注意：`pm2 restart` 只重启进程，**不会重新编译**。更新代码的标准流程见第八节。

---

## 五、部署前端 + nginx

```bash
cd /opt/event-plan/web
npm ci
npm run build                 # 产物在 web/dist

# 拷到 nginx 目录
sudo rm -rf /var/www/event-plan/*
sudo cp -r dist/* /var/www/event-plan/
sudo chown -R www-data:www-data /var/www/event-plan
```

### nginx 配置

新建 `/etc/nginx/sites-available/event-plan`：

```nginx
server {
    listen 80;
    server_name your-domain.com;

    root /var/www/event-plan;
    index index.html;

    # 前端路由：找不到文件就回 index.html（SPA 必须有这一行）
    location / {
        try_files $uri $uri/ /index.html;
    }

    # 带 hash 的静态资源可以长缓存
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # API 反代到 Node
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
    gzip_min_length 1k;
}
```

```bash
sudo ln -s /etc/nginx/sites-available/event-plan /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

此时用 `http://服务器IP` 应该能打开登录页。

---

## 六、域名与 HTTPS

1. 域名解析：A 记录指向 ECS 公网 IP（生效通常 10 分钟内）
2. 阿里云控制台申请**免费 DV 证书**（单域名，一年期），下载 nginx 版
3. 上传证书到服务器：

```bash
sudo mkdir -p /etc/nginx/ssl
sudo cp your-domain.pem /etc/nginx/ssl/
sudo cp your-domain.key /etc/nginx/ssl/
sudo chmod 600 /etc/nginx/ssl/*
```

4. nginx 加 443：

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name your-domain.com;

    ssl_certificate     /etc/nginx/ssl/your-domain.pem;
    ssl_certificate_key /etc/nginx/ssl/your-domain.key;
    ssl_protocols TLSv1.2 TLSv1.3;

    # 其余 location 和上面 80 端口那份完全一样
}

server {
    listen 80;
    server_name your-domain.com;
    return 301 https://$host$request_uri;
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

5. **HTTPS 通了之后**，再去改 `server/.env`：

```ini
COOKIE_SECURE=true
```

然后 `pm2 restart event-plan --update-env`。

> 顺序不能反：先开 secure 再配 HTTPS，登录会一直失败，而且错误现象是「接口 200 但没有 Cookie」，很难查。

---

## 七、验收清单

按顺序过一遍，全绿才算上线完成：

- [ ] `curl https://你的域名/api/health` 返回 `{"ok":true,...}`
- [ ] 打开首页，能正常登录
- [ ] 登录后刷新页面，**仍然是登录状态**（这条验证 Cookie 配置）
- [ ] 新建一条事件 → 刷新 → 还在
- [ ] 新建一个计划，勾选步骤，进度条会动
- [ ] 今日日程能加行、能保存
- [ ] 日历上跨天事件出现在**开始那一天**的格子里
- [ ] `date` 显示的时间和你在东八区的时间一致（验证时区）
- [ ] 手机 4G 网络下能打开（验证安全组和带宽）

---

## 八、日常更新流程

```bash
cd /opt/event-plan
git pull

# 后端
cd server
npm ci                      # 依赖有变动才需要
npx prisma migrate deploy   # 有迁移才需要
npm run build
pm2 restart event-plan

# 前端
cd ../web
npm ci
npm run build
sudo rm -rf /var/www/event-plan/*
sudo cp -r dist/* /var/www/event-plan/
sudo chown -R www-data:www-data /var/www/event-plan
```

前端文件名带 hash，不需要手动清缓存；`index.html` 由 nginx 每次回源读取。

### 备份（强烈建议）

```bash
# 每天凌晨 3 点备份数据库，保留 7 天
crontab -e
0 3 * * * mysqldump -u eventplan -p'你的密码' event_plan | gzip > /home/ubuntu/backup/event_plan_$(date +\%F).sql.gz && find /home/ubuntu/backup -name "*.sql.gz" -mtime +7 -delete
```

备份文件定期拉到本地或对象存储，别只留在同一台机器上。

---

## 九、常见故障对照表

| 现象 | 原因 | 处理 |
|---|---|---|
| 登录接口 200，但刷新就掉登录 | Cookie 的 `secure` 与访问协议不匹配 | HTTPS 下必须 `COOKIE_SECURE=true`，HTTP 下必须 `false` |
| 页面能开，所有接口 404 | nginx 少了 `/api/` 反代 | 检查 `location /api/`，注意结尾的斜杠 |
| 刷新任意子路由 404 | SPA 兜底缺失 | `try_files $uri $uri/ /index.html;` |
| 白屏，控制台报 404 找 js | 静态文件没拷全 / 路径不对 | 确认 `/var/www/event-plan/index.html` 存在 |
| 数据库报 `Access denied` | 用户只授权了 `localhost`，而应用连的是 `127.0.0.1` | 重新授权 `'eventplan'@'127.0.0.1'` |
| 插入中文/emoji 报错 | 库或表不是 `utf8mb4` | 建库时指定，已有库执行 `ALTER DATABASE ... CHARACTER SET utf8mb4` |
| 时间差 8 小时 / 日期差一天 | 服务器时区是 UTC | `timedatectl set-timezone Asia/Shanghai` 后重启 pm2 |
| `prisma: command not found` | 用 `--omit=dev` 装了依赖 | 重新 `npm ci`（不带 omit） |
| 国内访问慢、prisma 装不上 | 二进制下载走 GitHub | 设 `PRISMA_ENGINES_MIRROR=https://npmmirror.com/mirrors/prisma` 后重装 |
| 80 端口访问被拦、443 也打不开 | 域名未备案 | 备案，或换中国香港节点 |
