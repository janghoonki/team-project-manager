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

    // 등록 → 진행 중 → 완료 → 예정 복귀, 내용 보존·새로고침 유지 확인.
    const original = await page.evaluate(() => TeamStore.getTasks().data[0]);
    await page.locator("#task-title").fill("작성 중인 다음 업무");
    for (const [value, label] of [["doing", "진행 중"], ["done", "완료"], ["todo", "예정"]]) {
      await page.locator(".task-status-select").selectOption(value);
      assert.equal(await page.locator(".task-item .badge").first().textContent(), label);
      assert.match(await page.locator("#page-message").innerText(), /상태를/);
      assert.equal(await page.locator("#task-title").inputValue(), "작성 중인 다음 업무");
      assert.equal(await page.locator(".task-status-select").evaluate(el => el === document.activeElement), true);
    }
    await page.locator(".task-status-select").selectOption("done");
    await page.reload();
    assert.equal(await page.locator(".task-status-select").inputValue(), "done");
    assert.equal(await page.locator(".task-item .badge").first().textContent(), "완료");
    const changed = await page.evaluate(() => TeamStore.getTasks().data[0]);
    for (const field of ["id", "title", "description", "assigneeId", "dueDate", "priority", "createdAt"]) {
      assert.equal(changed[field], original[field]);
    }

    // 내용 수정: 필드 채움, 공백 제목 차단, 저장·재조회·취소·상태 보존.
    await page.locator(".edit-task").click();
    assert.equal(await page.locator("#task-title").inputValue(), original.title);
    assert.equal(await page.locator("#task-assignee").inputValue(), "member-b");
    assert.equal(await page.locator("#task-due-date").inputValue(), "2026-10-20");
    await page.locator("#task-title").fill("   ");
    await page.locator("#submit-task").click();
    assert.equal(await page.evaluate(() => TeamStore.getTasks().data[0].title), original.title);
    await page.locator("#task-title").fill("화면 설계 수정본");
    await page.locator("#task-description").fill("변경한 상세 내용");
    await page.locator("#task-assignee").selectOption("member-c");
    await page.locator("#task-due-date").fill("2026-10-22");
    await page.locator("#task-priority").selectOption("low");
    // 수정 중 별도로 바꾼 진행 상태가 내용 저장으로 덮어써지지 않아야 합니다.
    await page.locator(".task-status-select").selectOption("doing");
    assert.equal(await page.locator("#task-title").inputValue(), "화면 설계 수정본");
    await page.locator("#submit-task").click();
    assert.equal(await page.locator(".task-item").count(), 1);
    assert.match(await page.locator("#page-message").innerText(), /수정했습니다/);
    await page.reload();
    const edited = await page.evaluate(() => TeamStore.getTasks().data[0]);
    assert.equal(edited.id, original.id);
    assert.equal(edited.createdAt, original.createdAt);
    assert.equal(edited.title, "화면 설계 수정본");
    assert.equal(edited.description, "변경한 상세 내용");
    assert.equal(edited.assigneeId, "member-c");
    assert.equal(edited.dueDate, "2026-10-22");
    assert.equal(edited.priority, "low");
    assert.equal(edited.status, "doing");
    await page.locator(".edit-task").click();
    await page.locator("#task-title").fill("취소할 변경");
    await page.locator("#cancel-edit").click();
    assert.equal(await page.evaluate(() => TeamStore.getTasks().data[0].title), edited.title);
    assert.equal(await page.locator("#form-heading").textContent(), "새 할 일");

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

    // 담당자와 상태는 AND 조건이며, 조회 조건 변경으로 원본을 저장하지 않습니다.
    const beforeFilters = await page.evaluate(key => localStorage.getItem(key), KEY);
    await page.locator("#task-title").fill("필터를 바꿔도 유지할 초안");
    await page.locator("#filter-assignee").selectOption("member-c");
    assert.equal(await page.locator(".task-item").count(), 1);
    await page.locator("#filter-status").selectOption("doing");
    assert.equal(await page.locator(".task-item").count(), 1);
    assert.equal(await page.locator("#task-count").textContent(), "1 / 전체 2개");
    await page.locator("#filter-status").selectOption("done");
    assert.equal(await page.locator(".task-item").count(), 0);
    assert.equal(await page.locator("#no-filter-results").isVisible(), true);
    assert.equal(await page.locator("#empty-state").isVisible(), false);
    await page.locator("#filter-assignee").selectOption("__unassigned__");
    await page.locator("#filter-status").selectOption("todo");
    assert.equal(await page.locator(".task-item").count(), 1);
    assert.equal(await page.locator("#task-title").inputValue(), "필터를 바꿔도 유지할 초안");
    await page.locator("#reset-filters").click();
    assert.equal(await page.locator(".task-item").count(), 2);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), beforeFilters);
    await page.locator("#task-title").fill("");

    // 수정 중 필터 변경도 편집 폼을 유지합니다.
    await page.locator(".edit-task").first().click();
    await page.locator("#task-title").fill("필터 변경 중인 수정 초안");
    await page.locator("#filter-assignee").selectOption("member-c");
    assert.equal(await page.locator("#task-title").inputValue(), "필터 변경 중인 수정 초안");
    assert.equal(await page.locator("#submit-task").textContent(), "수정 저장");
    await page.locator("#reset-filters").click();
    await page.locator("#cancel-edit").click();

    // 상태 변경으로 현재 필터에서 제외되면 결과·개수·키보드 초점이 갱신됩니다.
    await page.locator("#filter-status").selectOption("todo");
    await page.locator(".task-status-select").selectOption("done");
    assert.equal(await page.locator(".task-item").count(), 0);
    assert.equal(await page.locator("#filter-status").inputValue(), "todo");
    assert.equal(await page.locator("#filter-status").evaluate(el => el === document.activeElement), true);
    await page.locator("#reset-filters").click();
    await page.locator(".task-status-select").first().selectOption("todo");

    // 현재 조건과 다른 신규 업무는 저장되며 화면에 숨겨진 이유를 안내합니다.
    await page.locator("#filter-status").selectOption("done");
    await page.locator("#task-title").fill("필터 숨김 등록 테스트");
    await page.locator("#submit-task").click();
    assert.equal(await page.locator(".task-item").count(), 0);
    assert.equal(await page.evaluate(() => TeamStore.getTasks().data.length), 3);
    assert.match(await page.locator("#page-message").innerText(), /현재 필터 조건/);
    await page.locator("#reset-filters").click();
    page.once("dialog", dialog => dialog.accept());
    await page.locator(".task-item").filter({ has: page.getByRole("heading", { name: "필터 숨김 등록 테스트", exact: true }) }).locator(".delete-task").click();
    assert.equal(await page.locator(".task-item").count(), 2);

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
    const beforeFailure = await page.evaluate(key => localStorage.getItem(key), KEY);
    await page.locator(".task-status-select").first().selectOption("doing");
    assert.equal(await page.locator(".task-status-select").first().inputValue(), "todo");
    assert.equal(await page.locator(".task-item .badge").first().textContent(), "예정");
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), beforeFailure);
    assert.match(await page.locator("#page-message").innerText(), /상태를 변경하지 못했습니다/);
    await page.locator("#task-title").fill("저장 실패 시 남아 있어야 하는 입력");
    await page.locator("#submit-task").click();
    assert.equal(await page.locator("#task-title").inputValue(), "저장 실패 시 남아 있어야 하는 입력");
    assert.equal(await page.locator(".task-item").count(), 2);
    assert.match(await page.locator("#page-message").innerText(), /저장하지 못했습니다/);
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });

    // 수정 저장 실패도 폼과 저장된 원본을 보존합니다.
    page.once("dialog", dialog => dialog.accept());
    await page.locator(".edit-task").first().click();
    await page.locator("#task-title").fill("수정 저장 실패 시 보존할 입력");
    await page.evaluate(() => {
      Storage.prototype.setItem = function () { throw new DOMException("Full", "QuotaExceededError"); };
    });
    const beforeEditFailure = await page.evaluate(key => localStorage.getItem(key), KEY);
    await page.locator("#submit-task").click();
    assert.equal(await page.locator("#task-title").inputValue(), "수정 저장 실패 시 보존할 입력");
    assert.equal(await page.locator("#submit-task").textContent(), "수정 저장");
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), beforeEditFailure);
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
    await page.locator("#cancel-edit").click();

    // 작성 중 내용을 다른 수정 버튼으로 덮기 전에 확인합니다.
    await page.locator("#task-title").fill("유지할 새 업무 초안");
    page.once("dialog", dialog => dialog.dismiss());
    await page.locator(".edit-task").first().click();
    assert.equal(await page.locator("#task-title").inputValue(), "유지할 새 업무 초안");
    assert.equal(await page.locator("#form-heading").textContent(), "새 할 일");

    // 삭제 취소와 저장 실패는 기존 목록·입력·저장 데이터를 유지합니다.
    const beforeDelete = await page.evaluate(key => localStorage.getItem(key), KEY);
    page.once("dialog", dialog => dialog.dismiss());
    await page.locator(".delete-task").first().click();
    assert.equal(await page.locator(".task-item").count(), 2);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), beforeDelete);
    assert.equal(await page.locator("#task-title").inputValue(), "유지할 새 업무 초안");
    await page.evaluate(() => {
      Storage.prototype.setItem = function () { throw new DOMException("Full", "QuotaExceededError"); };
    });
    page.once("dialog", dialog => dialog.accept());
    await page.locator(".delete-task").first().click();
    assert.equal(await page.locator(".task-item").count(), 2);
    assert.equal(await page.locator(".delete-task").first().isEnabled(), true);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), beforeDelete);
    assert.equal(await page.locator("#task-title").inputValue(), "유지할 새 업무 초안");
    assert.match(await page.locator("#page-message").innerText(), /삭제하지 못했습니다/);
    await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });

    // 다른 할 일 삭제는 수정 폼과 남은 항목·다른 데이터 목록을 보존합니다.
    page.once("dialog", dialog => dialog.accept());
    await page.locator(".edit-task").first().click();
    await page.locator("#task-title").fill("유지할 수정 초안");
    const beforeDeleteState = await page.evaluate(() => TeamStore.getState().data);
    page.once("dialog", dialog => dialog.accept());
    await page.locator(".delete-task").last().click();
    assert.equal(await page.locator(".task-item").count(), 1);
    assert.equal(await page.locator("#task-count").textContent(), "1개");
    assert.equal(await page.locator("#task-title").inputValue(), "유지할 수정 초안");
    assert.equal(await page.locator("#submit-task").textContent(), "수정 저장");
    const afterDeleteState = await page.evaluate(() => TeamStore.getState().data);
    assert.deepEqual(afterDeleteState.tasks, [beforeDeleteState.tasks[1]]);
    for (const field of ["project", "members", "events", "minutes", "resources"]) {
      assert.deepEqual(afterDeleteState[field], beforeDeleteState[field]);
    }

    // 수정 중인 할 일 삭제: 취소하면 폼 유지, 확정하면 새 입력 모드와 빈 목록.
    page.once("dialog", dialog => dialog.dismiss());
    await page.locator(".delete-task").click();
    assert.equal(await page.locator("#task-title").inputValue(), "유지할 수정 초안");
    page.once("dialog", dialog => dialog.accept());
    await page.locator(".delete-task").click();
    assert.equal(await page.locator("#form-heading").textContent(), "새 할 일");
    assert.equal(await page.locator("#task-title").inputValue(), "");
    assert.equal(await page.locator("#task-count").textContent(), "0개");
    assert.equal(await page.locator("#empty-state").isVisible(), true);
    assert.equal(await page.locator("#task-title").evaluate(el => el === document.activeElement), true);
    await page.reload();
    assert.equal(await page.locator(".task-item").count(), 0);
    assert.equal(await page.locator("#empty-state").isVisible(), true);

    // 손상 데이터는 자동 초기화하지 않습니다.
    await page.evaluate(key => localStorage.setItem(key, "{broken"), KEY);
    await page.reload();
    assert.equal(await page.locator("#task-title").isDisabled(), true);
    assert.equal(await page.locator("#filter-status").isDisabled(), true);
    assert.equal(await page.locator("#no-filter-results").isVisible(), false);
    assert.equal(await page.locator("#retry-load").isVisible(), true);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), "{broken");
    assert.match(await page.locator("#page-message").innerText(), /원본을 보존/);
    assert.deepEqual(errors, []);
    console.log("PASS: 담당자·상태·복합 필터, 미지정, 조건 초기화, 빈 결과 구분, 원본·입력 폼 보존, 필터 중 상태 변경·등록, 기존 CRUD, 모바일, 손상 데이터 보존");
    console.log("Screenshots: " + output);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
