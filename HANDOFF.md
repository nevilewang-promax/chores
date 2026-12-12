# 家务小屋交接

## 开工方式

工作区是 `D:\家务软件`，GitHub 仓库是 `nevilewang-promax/chores`。先读 `AGENTS.md`、`README.md` 和本文件，再检查 `git status --short --branch`。

新聊天的主 Agent 兼任产品经理，负责需求、集成和验收。小改动由主 Agent 直接处理。用户明确要求并行时，分别委派设计 Agent 做界面、工程 Agent 做实现、测试 Agent 做回归，再由主 Agent 汇总和验收。

## 当前进度

- React + TypeScript + Vite PWA，Go API，Supabase Auth + PostgreSQL。
- 已实现家庭邀请、滑卡认领、按耗时发币、共享客厅和家具商店、按房间管理家务模板，以及从主页快速发布。
- 「定期家务」支持每天或每周指定日期，卡片显示频率，后端防止同一模板同一天重复自动发布。
- 公网入口 [fishfolio.uk/chores](https://fishfolio.uk/chores) 跳转到 `https://app.fishfolio.uk/chores/`。Go 服务运行在这台电脑上，通过 Cloudflare Tunnel 提供访问。线上已部署家务库、邮箱确认回跳和定期家务。

## Git 快照

写下交接时，本地 `main` 最新提交为 `756352b`（房间卡片和快速发布），比 `origin/main` 的 `5691476` 多一个提交，暂无版本标签。下次开工以实际 Git 状态为准。

未提交改动包括 `/chores` 子路径与部署支持、邮箱确认回跳和测试、家务库名称及书签图标、定期家务前后端和 `003` 数据库迁移、`AGENTS.md` 发布规则，以及本交接文件。其中部分功能已部署线上，GitHub 尚未同步。

## 本地测试

- 本地试用地址为 [127.0.0.1:4173](http://127.0.0.1:4173/)。本地测试账号为 `a@home.test` 和 `b@home.test`，密码均为 `DemoHome123`。可用普通窗口和无痕窗口验证双人流程。
- 现有本地预览可能还在跑旧版。测试最新代码前，确认本地测试库按顺序应用了迁移（定期家务需要 `003`），重建并重启本地 Go API，再构建 `web/dist`。
- 本机的 `.local/trial.mjs` 提供模拟登录和 API 代理，`.local/verify-recurring.ps1` 使用隔离数据库跑 API 回归。`.local/` 由 Git 忽略。通用步骤见 [README.md](README.md) 和 [测试说明](tests/README.md)。

## 发布规则

默认只做本地开发和验证。只有用户明确说「更新线上」，才递增语义化版本号、提交、部署并验证，再为该版本打 `v<版本号>` 标签，把对应提交和标签同步到 GitHub。详见 [AGENTS.md](AGENTS.md)。
