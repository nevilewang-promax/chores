# 家务小屋

家人共享家务清单，滑卡认领，完成后按耗时赚币，用个人余额布置同一个客厅。iPhone 上可以从 Safari 添加到主屏幕。

## 开发

项目分为 `web/`（React、TypeScript、Vite）和 `server/`（Go、pgx）。需要 Node.js 22.12+、Go 和一个 Supabase 项目。

1. 在 Supabase 启用邮箱和密码登录。用 SQL Editor 或 `psql` 按编号应用 [数据库迁移](server/migrations/) 中尚未执行的 SQL 文件。
2. 参考 [后端环境变量](server/.env.example)，将变量注入 Go 进程。数据库连接串仅设置在后端。若服务商只支持 IPv4，可以使用 Supabase 的 session pooler 连接串。
3. 在 `server/` 运行 `go run .`。在 `web/` 将 [前端环境变量样例](web/.env.example) 复制到 `.env.local` 并填值，然后运行 `npm ci` 和 `npm run dev`。
4. 注册两名测试成员并加入同一家庭。若启用邮件确认，先完成邮件确认。测试环境可设置 `COUPON_CODE=COZYHOME500` 和 `COUPON_VALUE=500`，每人可在个人页兑换一次。

## 家庭试用部署

- **数据库与认证**。在 Supabase 应用迁移，并在 Auth 中设置网页正式 URL 和允许的回调地址。
- **Go API**。以 `server/` 为构建目录部署 Dockerfile，并在托管平台配置 HTTPS、环境变量和 `GET /health` 健康检查。将 `CORS_ORIGINS` 设为实际前端来源。家庭试用可按需启用测试券。
- **PWA**。Cloudflare Pages 以 `web` 为根目录，执行 `npm run build`，发布 `dist`。在构建环境注入前端变量，将 `VITE_API_URL` 指向 HTTPS API。接入自有子域名后，同步更新 CORS 和 Supabase Auth URL。
- **iPhone**。在 Safari 打开正式地址，从分享菜单选择「添加到主屏幕」，用邀请码加入同一个家庭。

### 部署到现有网站的子路径

用 `VITE_BASE_PATH=/chores/` 构建前端，保持 `VITE_API_URL` 为空。同源的 API 请求会发到 `/chores/api/`，PWA 的安装和服务工作线程也限制在 `/chores/`。Go 服务设置 `WEB_BASE_PATH=/chores` 和 `WEB_DIST_DIR` 指向构建后的 `dist`，由原站反向代理或 Tunnel 把 `/chores` 及其子路径原样转发。Tunnel 与 Go 服务同机时可以用 `BIND_HOST=127.0.0.1`。Supabase Auth 的 Site URL 与回调白名单填写带尾斜杠的最终 HTTPS 地址。

## 验收

`cd server && go test ./...` 编译并运行后端测试。`cd web && npm run build` 执行类型检查和生产构建。API 冒烟、WebKit 模拟及真机验收见 [测试说明](tests/README.md)。
