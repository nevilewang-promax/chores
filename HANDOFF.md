# 家务小屋交接

## 开工方式

工作区是 `D:\家务软件`，GitHub 仓库是 `nevilewang-promax/chores`。先读 `AGENTS.md`、`README.md` 和本文件，再检查 `git status --short --branch`。

新聊天的主 Agent 兼任产品经理，负责需求、集成和验收。小改动由主 Agent 直接处理。用户明确要求并行时，分别委派设计 Agent 做界面、工程 Agent 做实现、测试 Agent 做回归，再由主 Agent 汇总和验收。

## 当前进度

- React + TypeScript + Vite PWA，Go API，Supabase Auth + PostgreSQL。
- 已实现家庭邀请、滑卡认领、按耗时发币、共享客厅和家具商店、按房间管理家务模板，以及从主页快速发布。
- 「定期家务」支持每天或每周指定日期，卡片显示频率，后端防止同一模板同一天重复自动发布。
- 公网入口 [fishfolio.uk/chores](https://fishfolio.uk/chores) 跳转到 `https://app.fishfolio.uk/chores/`。Go 服务运行在这台电脑上，通过 Cloudflare Tunnel 提供访问。线上已部署家务库、邮箱确认回跳和定期家务。

## 0.2.0 发布范围

- `main` 已合入认领任务改版。待认领卡片显示发布人，左滑跳过、右滑认领；我的任务左滑放回、右滑填写实际耗时。闲置 10 秒后显示手势教学。
- 实际耗时上限取预估的两倍与 1440 分钟中的较小值。任务完成后，完成人和发布人各收到一条账本奖励通知。通知在确认前保留，自己发布并完成时先显示完成奖励，再显示发布奖励。
- 数据库按编号补齐迁移。`004` 更新每周指定日期，`005` 添加家务背景，`006` 保存奖励的已读状态。`006` 将历史奖励标为已读，发布后只为新完成记录弹窗。
- 线上沿用本机 Cloudflare Tunnel。生产前端用 `VITE_BASE_PATH=/chores/` 构建，API 保持同源。线上数据库与本地试用库分别维护。

## 本地测试

- 本地试用地址为 [127.0.0.1:4173](http://127.0.0.1:4173/)。本地测试账号为 `a@home.test` 和 `b@home.test`，密码均为 `DemoHome123`。可用普通窗口和无痕窗口验证双人流程。
- 测试最新代码前，确认本地测试库已按顺序应用 `001` 至 `006`，重建并重启本地 Go API，再构建 `web/dist`。
- 本机的 `.local/trial.mjs` 提供模拟登录和 API 代理，`.local/verify-task-rewards.ps1` 使用隔离数据库验证奖励和其他 API 功能。`.local/` 由 Git 忽略。通用步骤见 [README.md](README.md) 和 [测试说明](tests/README.md)。

## 发布规则

默认只做本地开发和验证。只有用户明确说「更新线上」，才递增语义化版本号、提交、部署并验证，再为该版本打 `v<版本号>` 标签，把对应提交和标签同步到 GitHub。详见 [AGENTS.md](AGENTS.md)。
