import assert from "node:assert/strict";

const appURL = process.env.CHORES_WEB_URL || "http://localhost:4173";
const { devices, webkit } = await import("playwright").catch((error) => {
  if (error.code === "ERR_MODULE_NOT_FOUND") {
    throw new Error("Install Playwright in tests/ before running this smoke test.", { cause: error });
  }
  throw error;
});

const browser = await webkit.launch();
try {
  const phone = devices["iPhone 13"];
  const page = await browser.newPage(phone);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const navigation = await page.goto(appURL);
  assert.ok(navigation?.ok(), "The web app did not return HTTP success");
  await page.getByRole("main", { name: "家务小屋", exact: true }).waitFor();
  await page.getByRole("button", { name: "创建账号", exact: true }).click();
  await page.getByLabel("昵称", { exact: true }).waitFor();
  if (process.env.CHORES_TEST_SIGNUP_REDIRECT) {
    const signupPath = /\/auth\/v1\/signup(?:\?|$)/;
    await page.route(signupPath, (route) => route.fulfill({
      status: 200,
      json: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", email: "signup@example.test" },
    }));
    await page.getByLabel("昵称", { exact: true }).fill("测试");
    await page.getByLabel("邮箱", { exact: true }).fill("signup@example.test");
    await page.getByLabel("密码", { exact: true }).fill("DemoSignUp123");
    const [signup] = await Promise.all([
      page.waitForRequest(request => request.method() === "POST" && signupPath.test(request.url()), { timeout: 10000 }),
      page.getByRole("button", { name: "注册", exact: true }).click(),
    ]);
    assert.equal(new URL(signup.url()).searchParams.get("redirect_to"), new URL("./", page.url()).href);
    console.log("PASS signup confirmation explicitly returns to the PWA base path");
    await page.reload();
  } else {
    await page.getByRole("button", { name: "已有账号，去登录", exact: true }).click();
  }
  await page.getByRole("button", { name: "登录", exact: true }).waitFor();
  const shell = await page.evaluate(() => ({
    manifestURL: document.querySelector('link[rel="manifest"]')?.href,
    touchIcon: document.querySelector('link[rel="apple-touch-icon"]')?.href,
    viewport: document.querySelector('meta[name="viewport"]')?.content,
    viewportWidth: document.documentElement.clientWidth,
    pageWidth: document.documentElement.scrollWidth,
    secure: window.isSecureContext,
  }));
  assert.ok(shell.manifestURL && shell.touchIcon, "Missing manifest or Apple touch icon");
  assert.match(shell.viewport, /width=device-width/);
  assert.equal(shell.viewportWidth, phone.viewport.width);
  assert.ok(shell.pageWidth <= shell.viewportWidth, "Page scrolls horizontally on iPhone");
  assert.equal(shell.secure, true, "Open the app over HTTPS or loopback");

  const manifestResponse = await page.request.get(shell.manifestURL);
  assert.ok(manifestResponse.ok(), "Manifest did not load");
  const manifest = await manifestResponse.json();
  assert.ok(manifest.name && manifest.short_name && manifest.start_url);
  assert.equal(manifest.display, "standalone");
  assert.ok(Array.isArray(manifest.icons));
  for (const size of ["192x192", "512x512"]) {
    const icon = manifest.icons.find((entry) => entry.sizes?.split(" ").includes(size));
    assert.ok(icon?.src, "Missing manifest icon advertised at " + size);
    const response = await page.request.get(new URL(icon.src, shell.manifestURL).href);
    assert.ok(response.ok(), "Manifest icon did not load at " + size);
    assert.match(response.headers()["content-type"] || "", /^image\//);
  }
  const touchIcon = await page.request.get(shell.touchIcon);
  assert.ok(touchIcon.ok(), "Apple touch icon did not load");
  assert.match(touchIcon.headers()["content-type"] || "", /^image\//);

  await page.waitForFunction(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const registration = await navigator.serviceWorker.getRegistration();
    return registration?.active?.state === "activated";
  });
  assert.deepEqual(errors, [], "Uncaught errors during the iPhone app startup");
  console.log("PASS iPhone 13 WebKit shell, layout, manifest, icons and active service worker");
} finally {
  await browser.close();
}
