// 실행: Playwright가 설치된 환경에서 node tests/browser.test.cjs
// 실제 사용자 브라우저와 분리된 임시 브라우저에서만 테스트합니다.
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const output = path.resolve(__dirname, "../../tmp/task-registration-qa");
const KEY = "team-project-manager:state";
const mime = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json" };
const server = http.createServer((request, response) => {
  const requested = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
  const file = path.resolve(root, "." + (requested === "/" ? "/tasks.html" : requested));
  if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "Content-Type": (mime[path.extname(file)] || "text/plain") + "; charset=utf-8" });
    response.end(data);
  });
});
(async () => {
  let browser;
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + server.address().port + "/tasks.html";
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(url);
    assert.equal(await page.locator("#task-fields").isDisabled(), false);
    assert.equal(await page.locator("#task-assignee option").count(), 5);
    assert.equal(await page.locator("#empty-state").isVisible(), true);
    await page.locator("#task-title").fill("   ");
    await page.locator("#submit-task").click();
    assert.equal(await page.locator(".task-item").count(), 0);
    await page.locator("#task-title").fill("할 일 등록 기능 검증");
    await page.locator("#task-description").fill("담당자와 마감일을 지정하고 새로고침 후 확인합니다.");
    await page.locator("#task-assignee").selectOption("member-b");
    await page.locator("#task-due-date").fill("2026-10-20");
    await page.locator("#task-priority").selectOption("high");
    await page.locator("#submit-task").click();
    assert.equal(await page.locator(".task-item").count(), 1);
    assert.match(await page.locator(".task-item").innerText(), /장훈기.*2026-10-20/);
    assert.match(await page.locator("#page-message").innerText(), /등록했습니다/);
    assert.equal(await page.locator("#task-title").inputValue(), "");
    await page.reload();
    assert.equal(await page.locator(".task-item").count(), 1);

    // 사용자 입력을 HTML로 실행하지 않고 텍스트로 표시하는지 확인합니다.
    const htmlText = '<img src=x onerror="window.injectionRan=true">';
    await page.locator("#task-title").fill(htmlText);
    await page.locator("#submit-task").click();
    assert.equal(await page.locator(".task-item").count(), 2);
    assert.equal(await page.locator(".task-item img").count(), 0);
    assert.equal(await page.evaluate(() => window.injectionRan), undefined);
    const rows = await page.evaluate(() => TeamStore.getTasks().data);
    assert.equal(rows[1].title, htmlText);
    assert.equal(rows[1].assigneeId, null);
    assert.equal(rows[1].dueDate, null);

    fs.mkdirSync(output, { recursive: true });
    await page.screenshot({ path: path.join(output, "desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await page.screenshot({ path: path.join(output, "mobile.png"), fullPage: true });

    // 저장 실패 시 입력 유지 및 거짓 성공/목록 추가 방지.
    await page.evaluate(() => {
      window.originalSetItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function () { throw new DOMException("Full", "QuotaExceededError"); };
    });
    await page.locator("#task-title").fill("저장 실패 시 남아 있어야 하는 입력");
    await page.locator("#submit-task").click();
    assert.equal(await page.locator("#task-title").inputValue(), "저장 실패 시 남아 있어야 하는 입력");
    assert.equal(await page.locator(".task-item").count(), 2);
    assert.match(await page.locator("#page-message").innerText(), /저장하지 못했습니다/);
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });

    // 손상 데이터는 자동 초기화하지 않습니다.
    await page.evaluate(key => localStorage.setItem(key, "{broken"), KEY);
    await page.reload();
    assert.equal(await page.locator("#task-title").isDisabled(), true);
    assert.equal(await page.locator("#retry-load").isVisible(), true);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), "{broken");
    assert.match(await page.locator("#page-message").innerText(), /원본을 보존/);
    assert.deepEqual(errors, []);
    console.log("PASS: 등록, 필수 입력, 담당자·날짜, 새로고침 유지, 텍스트 출력, 모바일 너비, 저장 실패, 손상 데이터 보존");
    console.log("Screenshots: " + output);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
