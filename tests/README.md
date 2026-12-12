# 家务小屋验收

## API 冒烟测试

需要 Node.js 20 或以上。启动应用和已迁移的测试数据库后，在项目根目录运行。

```powershell
$env:CHORES_API_URL = 'http://localhost:8080'
node tests/api-smoke.mjs
```

此命令验证缺失凭据和无效凭据均返回 HTTP 401。完整测试需要两个不同的 Supabase 测试用户的 **access token**。两个用户都需要尚未加入家庭。

```powershell
$env:CHORES_TOKEN_A = Read-Host '测试用户 A 的 access token'
$env:CHORES_TOKEN_B = Read-Host '测试用户 B 的 access token'
node tests/api-smoke.mjs
Remove-Item Env:CHORES_TOKEN_A, Env:CHORES_TOKEN_B
```

完整测试会在指定的数据库创建一个家庭及两名成员的测试数据，并验证加入前的跨家庭写入拒绝、邀请加入、任务批量发布与重试、模板快照、认领和释放、并发认领、重复提交完成、积分结算、优惠码、购买和摆放。每次完整运行请用一对新的测试用户，或在专用测试环境中重置数据库和用户。请勿使用真实家庭的访问令牌，也不要把测试令牌保存到仓库。

测试服务要启用优惠码并提供足够购买一件装饰的币。脚本默认用 `COZYHOME500` 和 500 币，可通过 `CHORES_TEST_COUPON_CODE` 和 `CHORES_TEST_COUPON_VALUE` 对应测试服务的配置。

## 模拟 iPhone 的浏览器冒烟测试

启动生产构建的预览服务。以下命令使用本地预览地址，也可通过 `CHORES_WEB_URL` 指定部署后的 HTTPS URL。

```powershell
npm install --prefix tests --no-save --no-package-lock playwright
npm exec --prefix tests -- playwright install webkit
$env:CHORES_WEB_URL = 'http://localhost:4173'
node tests/pwa-smoke.mjs
```

测试使用 WebKit 的 iPhone 13 设备配置，检查登录和注册界面切换、首屏宽度、独立窗口清单、图标、服务工作线程和未捕获的启动错误。

回归确认邮件地址时，以 `VITE_BASE_PATH=/chores/` 构建测试页面，将 `VITE_SUPABASE_URL` 设为测试页面的同源地址，发布到预览服务，再以 `CHORES_TEST_SIGNUP_REDIRECT=1` 运行。测试拦截注册请求并核对回跳地址，无需发送邮件。

## 两台 iPhone 真机验收

1. 两台 iPhone 用 Safari 打开同一 HTTPS 地址，通过分享菜单添加到主屏幕。分别从图标启动，用不同测试账户登录。
2. A 创建家庭和邀请码，B 用邀请码加入。A 点房间标签并左右滑动切换房间。点卡片编辑模板，点右上角加号修改本次的描述和预计耗时并发布。B 看到任务，A 再打开卡片核对模板。
3. B 认领并完成任务。切回 A 的应用查看状态、创建者奖励与每周工时。两台手机关闭重开，核对状态和余额。
4. 两台手机同时认领一项未认领的任务。确认只有一个人认领成功。胜者完成时快速连点并重开，确认奖励只发一次。
5. A 用测试优惠码领取余额、购买并摆放一件装饰。重开后核对扣款、已拥有状态和摆放位置。
6. A 点主页的大加号，选房间并勾选同时保存为模板。核对待领取任务和对应房间的模板各出现一次。

浏览器模拟覆盖页面和 PWA 资源。真机步骤验证 iOS 安装、系统启动和两台设备之间的体验。
