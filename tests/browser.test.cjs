// 실행: Playwright + Chrome 환경에서 node tests/browser.test.cjs
// 테스트마다 독립 브라우저 저장소를 사용합니다. 실제 사용자 데이터는 읽거나 변경하지 않습니다.
const { chromium } = require("playwright");
const fs = require("node:fs"), path = require("node:path"), http = require("node:http"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."), KEY = "team-project-manager:state";
const server = http.createServer((request, response) => {
  const file = path.resolve(root, "." + new URL(request.url, "http://localhost").pathname);
  if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404).end(); return; }
    response.setHeader("Content-Type", ({ ".html": "text/html", ".css": "text/css", ".js": "text/javascript" })[path.extname(file)] || "text/plain");
    response.end(data);
  });
});
(async () => {
  let browser;
  let passed = 0;
  const check = async (name, action) => { await action(); passed++; console.log("PASS " + name); };
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + server.address().port;
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 835 }, timezoneId: "America/Los_Angeles" });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.clock.setFixedTime(new Date("2026-10-19T03:00:00Z"));
    await page.goto(url + "/tasks.html");
    const row = id => page.locator('.task-item[data-task-id="' + id + '"]');
    const menuItem = async (id, label) => {
      await row(id).locator(".task-menu-trigger").click();
      return row(id).getByRole("menuitem", { name: label, exact: true });
    };
    const closePanel = async () => { if (await page.locator("#search-filter-panel").isVisible()) await page.locator("#close-filters").click(); };
    const resetFilters = async () => { await page.locator("#shell-task-search").click(); await page.locator("#reset-filters").click(); await closePanel(); };
    const accept = () => page.once("dialog", dialog => dialog.accept());
    let original;
    await check("빈 카드·엠블럼·모달 접근성과 포커스 가두기", async () => {
      assert.equal(await page.locator("#empty-state").isVisible(), true);
      assert.equal(await page.locator(".brand-emblem").textContent(), "팀");
      assert.equal(await page.locator("#task-dialog").isVisible(), false);
      await page.locator("#new-task").click();
      assert.equal(await page.locator("#task-dialog").getAttribute("aria-modal"), "true");
      assert.equal(await page.locator("#task-title").evaluate(el => el === document.activeElement), true);
      await page.keyboard.press("Shift+Tab");
      assert.equal(await page.locator("#submit-task").evaluate(el => el === document.activeElement), true);
      await page.keyboard.press("Tab");
      assert.equal(await page.locator("#task-title").evaluate(el => el === document.activeElement), true);
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("#task-dialog").isVisible(), false);
      assert.equal(await page.locator("#new-task").evaluate(el => el === document.activeElement), true);
    });
    await check("등록·공백 제목 차단·한국 날짜 그룹·안전한 텍스트 출력", async () => {
      await page.locator("#new-task").click();
      await page.locator("#task-title").fill("   "); await page.locator("#submit-task").click();
      assert.equal(await page.locator("#task-dialog").isVisible(), true);
      assert.equal(await page.locator(".task-item").count(), 0);
      await page.locator("#task-title").fill('<img src=x onerror="window.injectionRan=true">');
      await page.locator("#task-description").fill("원본 상세 내용");
      await page.locator('#task-assignee .choice-chip:has(input[value=\"member-b\"])').click();
      await page.locator("#task-due-date").fill("2026-10-19");
      await page.locator('#task-priority .choice-chip:has(input[value=\"high\"])').click();
      await page.locator("#submit-task").click();
      assert.equal(await page.locator("#task-dialog").isVisible(), false);
      original = await page.evaluate(() => TeamStore.getTasks().data[0]);
      assert.equal(await page.locator('[data-group="today"] .task-item').count(), 1);
      assert.equal(await page.locator(".task-item img").count(), 0);
      assert.equal(await page.evaluate(() => window.injectionRan), undefined);
      assert.equal(await row(original.id).locator(".task-title").textContent(), original.title);
      assert.equal(await row(original.id).locator(".task-avatar").getAttribute("aria-label"), "장훈기");
    });
    await check("완료 원형 체크·취소선·예정 복귀·세 상태 select·새로고침 유지", async () => {
      await row(original.id).locator(".task-check").click();
      assert.equal(await row(original.id).locator(".task-check").getAttribute("aria-pressed"), "true");
      assert.match(await row(original.id).locator(".task-title").evaluate(el => getComputedStyle(el).textDecorationLine), /line-through/);
      await row(original.id).locator(".task-check").click();
      assert.equal(await row(original.id).locator(".task-status-select").inputValue(), "todo");
      await row(original.id).locator(".task-status-select").selectOption("doing");
      await page.reload();
      assert.equal(await row(original.id).locator(".task-status-select").inputValue(), "doing");
    });
    await check("⋮ 메뉴 방향키·Escape와 수정 모달 진입", async () => {
      const trigger = row(original.id).locator(".task-menu-trigger");
      await trigger.focus(); await page.keyboard.press("ArrowDown");
      assert.equal(await row(original.id).getByRole("menuitem", { name: "수정", exact: true }).evaluate(el => el === document.activeElement), true);
      await page.keyboard.press("ArrowDown");
      assert.equal(await row(original.id).getByRole("menuitem", { name: "삭제", exact: true }).evaluate(el => el === document.activeElement), true);
      await page.keyboard.press("ArrowUp"); await page.keyboard.press("Escape");
      assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
      await trigger.click(); await row(original.id).getByRole("menuitem", { name: "수정", exact: true }).click();
      assert.equal(await page.locator("#task-title").inputValue(), original.title);
      assert.equal(await page.locator('#task-assignee input:checked').inputValue(), "member-b");
    });
    await check("작성 중 Escape·X 닫기 확인: 취소 시 초안 유지·수락 시 포커스 복귀", async () => {
      await page.locator("#task-title").fill("취소할 초안");
      page.once("dialog", dialog => dialog.dismiss()); await page.keyboard.press("Escape");
      assert.equal(await page.locator("#task-dialog").isVisible(), true);
      assert.equal(await page.locator("#task-title").inputValue(), "취소할 초안");
      accept(); await page.locator("#close-task-dialog").click();
      assert.equal(await page.locator("#task-dialog").isVisible(), false);
      assert.equal(await row(original.id).locator(".task-menu-trigger").evaluate(el => el === document.activeElement), true);
      assert.equal(await page.evaluate(() => TeamStore.getTasks().data[0].title), original.title);
    });
    await check("내용 수정·그룹 이동·ID/생성시각/진행상태 유지", async () => {
      await (await menuItem(original.id, "수정")).click();
      await page.locator("#task-title").fill("수정한 업무");
      await page.locator("#task-description").fill("변경한 상세 내용");
      await page.locator('#task-assignee .choice-chip:has(input[value=\"member-c\"])').click();
      await page.locator("#task-due-date").fill("2026-10-20");
      await page.locator('#task-priority .choice-chip:has(input[value=\"low\"])').click();
      await page.locator("#submit-task").click();
      const changed = await page.evaluate(() => TeamStore.getTasks().data[0]);
      assert.equal(changed.id, original.id); assert.equal(changed.createdAt, original.createdAt);
      assert.equal(changed.status, "doing"); assert.equal(changed.description, "변경한 상세 내용");
      assert.equal(changed.assigneeId, "member-c"); assert.equal(changed.priority, "low");
      assert.equal(await page.locator('[data-group="tomorrow"] .task-item').count(), 1);
      assert.equal(await page.locator('[data-group="today"]').count(), 0);
      await page.reload(); assert.equal(await row(original.id).locator(".task-title").textContent(), "수정한 업무");
    });
    await check("6개 날짜 그룹·지난 마감·마감 없음·빈 그룹 숨김", async () => {
      await page.evaluate(() => {
        for (const input of [
          { title: "설계 검토", assigneeId: "member-a", dueDate: "2026-10-19" },
          { title: "자료 조사", assigneeId: "member-a", dueDate: "2026-10-21", status: "done" },
          { title: "발표 준비", assigneeId: null, dueDate: "2026-10-26", status: "doing" },
          { title: "오류 수정", assigneeId: "member-b", dueDate: "2026-10-18" },
          { title: "자료 링크", assigneeId: null, dueDate: null, status: "done" },
          { title: "오늘 미팅", assigneeId: "member-c", dueDate: "2026-10-19", status: "doing" }
        ]) { const result = TeamStore.addTask(input); if (!result.ok) throw Error(result.error); }
      });
      await page.reload();
      assert.deepEqual(await page.locator(".task-group").evaluateAll(nodes => nodes.map(node => node.dataset.group)),
        ["today", "tomorrow", "week", "future", "overdue", "undated"]);
      assert.equal(await page.locator(".task-item").count(), 7);
    });
    await check("제목·담당자·상태 AND 필터, 원본 유지, 초기화", async () => {
      const before = await page.evaluate(key => localStorage.getItem(key), KEY);
      await page.locator("#shell-task-search").fill("자료");
      assert.equal(await page.locator("#search-filter-panel").isVisible(), true);
      await page.locator("#filter-assignee").selectOption("__unassigned__");
      await page.locator("#filter-status").selectOption("done");
      assert.equal(await page.locator(".task-item").count(), 1);
      assert.equal(await page.locator(".task-title").textContent(), "자료 링크");
      await page.locator("#filter-assignee").selectOption("member-a");
      assert.equal(await page.locator(".task-title").textContent(), "자료 조사");
      await page.locator("#filter-status").selectOption("doing");
      assert.equal(await page.locator(".task-item").count(), 0);
      assert.equal(await page.locator("#no-filter-results").isVisible(), true);
      assert.equal(await page.locator("#empty-state").isVisible(), false);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), before);
      await page.locator("#reset-filters").click();
      assert.equal(await page.locator("#shell-task-search").inputValue(), "");
      assert.equal(await page.locator(".task-item").count(), 7);
      await page.keyboard.press("Escape");
      assert.equal(await page.locator("#search-filter-panel").isVisible(), false);
      assert.equal(await page.locator("#shell-task-search").evaluate(el => el === document.activeElement), true);
    });
    await check("현재 필터 밖의 신규 등록 안내와 상태 변경 후 결과 갱신", async () => {
      await page.locator("#shell-task-search").click(); await page.locator("#filter-status").selectOption("doing");
      await closePanel();
      const target = page.locator(".task-item").filter({ has: page.locator(".task-title", { hasText: "오늘 미팅" }) });
      await target.locator(".task-check").click();
      assert.equal(await page.locator(".task-title").filter({ hasText: "오늘 미팅" }).count(), 0);
      await page.locator("#new-task").click();
      await page.locator("#task-title").fill("조건 밖 새 업무"); await page.locator("#submit-task").click();
      assert.match(await page.locator("#page-message").innerText(), /현재 필터 조건/);
      assert.equal(await page.locator("#task-dialog").isVisible(), false);
      await resetFilters(); assert.equal(await page.locator(".task-item").count(), 8);
    });
    await check("등록 저장 실패 시 모달과 입력 유지", async () => {
      await page.evaluate(() => {
        window.originalSetItem = Storage.prototype.setItem;
        Storage.prototype.setItem = function () { throw new DOMException("Full", "QuotaExceededError"); };
      });
      const before = await page.evaluate(key => localStorage.getItem(key), KEY);
      await page.locator("#new-task").click(); await page.locator("#task-title").fill("저장 실패 초안");
      await page.locator("#submit-task").click();
      assert.equal(await page.locator("#task-dialog").isVisible(), true);
      assert.equal(await page.locator("#task-title").inputValue(), "저장 실패 초안");
      assert.match(await page.locator("#modal-message").innerText(), /저장하지 못했습니다/);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), before);
      accept(); await page.locator("#close-task-dialog").click();
    });
    await check("수정·상태·체크·삭제 실패 시 원본 보존", async () => {
      const before = await page.evaluate(key => localStorage.getItem(key), KEY);
      await (await menuItem(original.id, "수정")).click(); await page.locator("#task-title").fill("실패할 수정");
      await page.locator("#submit-task").click();
      assert.equal(await page.locator("#task-title").inputValue(), "실패할 수정");
      assert.equal(await page.locator("#submit-task").textContent(), "수정 저장");
      accept(); await page.locator("#close-task-dialog").click();
      await row(original.id).locator(".task-status-select").selectOption("done");
      assert.equal(await row(original.id).locator(".task-status-select").inputValue(), "doing");
      await row(original.id).locator(".task-check").click();
      assert.equal(await row(original.id).locator(".task-check").getAttribute("aria-pressed"), "false");
      accept(); await (await menuItem(original.id, "삭제")).click();
      assert.match(await page.locator("#page-message").innerText(), /삭제하지 못했습니다/);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), before);
      await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
    });
    await check("삭제 취소·확정, 다른 데이터 보존과 빈 그룹 제거", async () => {
      const before = await page.evaluate(() => TeamStore.getState().data);
      page.once("dialog", dialog => dialog.dismiss()); await (await menuItem(original.id, "삭제")).click();
      assert.equal(await row(original.id).count(), 1);
      accept(); await (await menuItem(original.id, "삭제")).click();
      assert.equal(await row(original.id).count(), 0); assert.equal(await page.locator('[data-group="tomorrow"]').count(), 0);
      const after = await page.evaluate(() => TeamStore.getState().data);
      for (const key of ["project", "members", "events", "minutes", "resources"]) assert.deepEqual(after[key], before[key]);
      await page.reload(); assert.equal(await row(original.id).count(), 0);
    });
    await check("모바일 행·모달 너비와 키보드 메뉴/모달 조작", async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.locator("#new-task").click();
      const rect = await page.locator("#task-dialog").boundingBox();
      assert(rect.x >= 0 && rect.x + rect.width <= 390);
      await page.keyboard.press("Escape"); assert.equal(await page.locator("#task-dialog").isVisible(), false);
      for (const width of [320, 390, 768]) {
        await page.setViewportSize({ width, height: 700 }); await page.locator("#new-task").click();
        const box = await page.locator("#task-dialog").boundingBox();
        assert(box.x >= 0 && box.x + box.width <= width);
        assert.equal(await page.locator("#task-dialog").evaluate(el => el.scrollWidth <= el.clientWidth), true);
        await page.keyboard.press("Escape");
      }
      await page.setViewportSize({ width: 1440, height: 835 });
    });
    await check("모달 중 읽기 실패 시 닫기 유지·복구 버튼으로 초점 이동", async () => {
      const fresh = await browser.newContext(), p = await fresh.newPage();
      await p.goto(url + "/tasks.html"); await p.locator("#new-task").click();
      await p.evaluate(() => {
        Storage.prototype.getItem = function () { throw new Error("blocked"); };
        document.dispatchEvent(new Event("visibilitychange"));
      });
      assert.equal(await p.locator("#new-task").isDisabled(), true);
      await p.locator("#close-task-dialog").click();
      assert.equal(await p.locator("#task-dialog").isVisible(), false);
      assert.equal(await p.locator("#retry-load").evaluate(el => el === document.activeElement), true);
      await fresh.close();
    });
    await check("삭제 후 완전한 빈 목록과 새로고침 유지", async () => {
      while (await page.locator(".task-item").count()) {
        const id = await page.locator(".task-item").first().getAttribute("data-task-id");
        accept(); await (await menuItem(id, "삭제")).click();
      }
      assert.equal(await page.locator("#empty-state").isVisible(), true);
      await page.reload(); assert.equal(await page.locator(".task-item").count(), 0);
    });
    await check("손상 데이터는 원본 보존, 검색/등록 비활성화", async () => {
      await page.evaluate(key => localStorage.setItem(key, "{broken"), KEY); await page.reload();
      assert.equal(await page.locator("#new-task").isDisabled(), true);
      assert.equal(await page.locator("#shell-task-search").isDisabled(), true);
      assert.equal(await page.locator("#retry-load").isVisible(), true);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), "{broken");
      assert.match(await page.locator("#page-message").innerText(), /원본을 보존/);
    });
    await check("한국 시간 자정에 오늘/내일/지난 마감 자동 재분류", async () => {
      const midnightContext = await browser.newContext({ timezoneId: "America/Los_Angeles" });
      const p = await midnightContext.newPage();
      await p.clock.install({ time: new Date("2026-10-19T03:00:00Z") });
      await p.clock.pauseAt(new Date("2026-10-19T14:59:59Z"));
      await p.goto(url + "/tasks.html");
      await p.evaluate(() => {
        TeamStore.addTask({ title: "자정 전 오늘", dueDate: "2026-10-19" });
        TeamStore.addTask({ title: "자정 전 내일", dueDate: "2026-10-20" });
        TeamStore.addTask({ title: "기한 없음" });
      }); await p.reload();
      assert.equal(await p.locator('[data-group="today"] .task-title').textContent(), "자정 전 오늘");
      assert.equal(await p.locator('[data-group="tomorrow"]').count(), 1);
      await p.clock.fastForward(1100);
      assert.equal(await p.locator('[data-group="today"] .task-title').textContent(), "자정 전 내일");
      assert.equal(await p.locator('[data-group="overdue"] .task-title').textContent(), "자정 전 오늘");
      assert.equal(await p.locator('[data-group="tomorrow"]').count(), 0);
      assert.equal(await p.locator('[data-group="undated"]').count(), 1);
      await midnightContext.close();
    });
    await check("6개 페이지의 엠블럼과 새 할 일 진입 링크", async () => {
      const fresh = await browser.newContext(), p = await fresh.newPage();
      for (const file of ["index", "members", "calendar", "minutes", "resources"]) {
        await p.goto(url + "/" + file + ".html");
        assert.equal(await p.locator(".brand-emblem").textContent(), "팀");
        assert.equal(await p.locator(".shell-new-task").getAttribute("href"), "tasks.html?action=new");
      }
      await p.locator(".shell-new-task").click();
      assert.equal(await p.locator("#task-dialog").isVisible(), true);
      await fresh.close();
    });
    await check("칩 라디오 기본값·방향키·날짜 빠른 선택과 기존 저장 형식", async () => {
      const fresh = await browser.newContext(), p = await fresh.newPage();
      await p.clock.setFixedTime(new Date("2026-10-31T03:00:00Z")); await p.goto(url + "/tasks.html");
      await p.locator("#new-task").click();
      assert.equal(await p.getByRole("radiogroup", { name: "우선순위" }).count(), 1);
      assert.equal(await p.getByRole("radio", { name: "보통", exact: true }).isChecked(), true);
      assert.equal(await p.getByRole("radio", { name: "미지정", exact: true }).isChecked(), true);
      assert.equal(await p.getByRole("radiogroup", { name: "담당자" }).getByRole("radio").count(), 5);
      await p.getByRole("radio", { name: "보통", exact: true }).focus(); await p.keyboard.press("ArrowRight");
      assert.equal(await p.getByRole("radio", { name: "높음", exact: true }).isChecked(), true);
      await p.getByRole("radio", { name: "미지정", exact: true }).focus(); await p.keyboard.press("ArrowRight");
      assert.equal(await p.getByRole("radio", { name: "이해담", exact: true }).isChecked(), true);
      await p.getByRole("radio", { name: "이해담", exact: true }).focus();
      await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      assert.equal(await p.getByRole("radio", { name: "이해담", exact: true }).evaluate(el => el === document.activeElement), true);
      await p.locator('[data-due-offset="1"]').click();
      assert.equal(await p.locator("#task-due-date").inputValue(), "2026-11-01");
      assert.equal(await p.locator('[data-due-offset="1"]').getAttribute("aria-pressed"), "true");
      await p.locator("#task-due-date").fill("2026-11-04");
      assert.equal(await p.locator('[data-due-offset="1"]').getAttribute("aria-pressed"), "false");
      await p.locator('[data-due-offset="0"]').click();
      await p.locator("#task-title").fill("칩 입력 확인"); await p.locator("#task-title").focus();
      await p.keyboard.press("Tab"); await p.keyboard.press("Shift+Tab");
      const style = await p.locator("#task-title").evaluate(el => ({ width: getComputedStyle(el).outlineWidth, radius: getComputedStyle(el).borderRadius }));
      assert.deepEqual(style, { width: "1px", radius: "8px" });
      assert.equal(await p.locator(".modal-footer button").count(), 1);
      await p.locator("#submit-task").click();
      const task = await p.evaluate(() => TeamStore.getTasks().data[0]);
      assert.equal(task.assigneeId, "member-a"); assert.equal(task.priority, "high"); assert.equal(task.dueDate, "2026-10-31");
      const selectStyle = await p.locator(".task-status-select").evaluate(el => ({ border: getComputedStyle(el).borderTopWidth, image: getComputedStyle(el).backgroundImage, appearance: getComputedStyle(el).appearance }));
      assert.deepEqual(selectStyle, { border: "0px", image: "none", appearance: "none" });
      await p.locator(".task-status-select").focus(); await p.keyboard.press("ArrowDown"); await p.keyboard.press("Enter");
      assert.equal(await p.evaluate(() => TeamStore.getTasks().data[0].status), "doing");
      await fresh.close();
    });
    await check("대시보드 5개 위젯·마감순·읽기 전용·월 이동과 마감 점", async () => {
      const fresh = await browser.newContext(), p = await fresh.newPage();
      await p.clock.setFixedTime(new Date("2026-10-31T03:00:00Z")); await p.goto(url + "/tasks.html");
      await p.evaluate(() => {
        for (const input of [
          { title: "기한 없음", dueDate: null }, { title: "완료 업무", dueDate: "2026-10-31", status: "done", assigneeId: "member-a" },
          { title: "마감 오늘", dueDate: "2026-10-31", assigneeId: "member-b" }, { title: "마감 내일", dueDate: "2026-11-01", status: "doing" },
          { title: "마감 3일 뒤", dueDate: "2026-11-03" }, { title: "마감 4일 뒤", dueDate: "2026-11-04" }, { title: "지난 마감", dueDate: "2026-10-30" }
        ]) { const result = TeamStore.addTask(input); if (!result.ok) throw Error(result.error); }
      });
      const before = await p.evaluate(key => localStorage.getItem(key), KEY);
      await p.goto(url + "/index.html");
      assert.equal(await p.locator(".dashboard-grid > .widget").count(), 5);
      assert.equal(await p.locator(".nearest-row").count(), 5);
      assert.equal(await p.locator(".nearest-row .widget-task-title").first().textContent(), "지난 마감");
      assert.equal(await p.locator(".display-check.is-done").count(), 1);
      assert.equal(await p.locator(".display-check").first().evaluate(el => el.tagName), "SPAN");
      assert.deepEqual(await p.locator(".imminent-row .widget-task-title").allTextContents(), ["마감 오늘", "마감 내일", "마감 3일 뒤"]);
      assert.equal(await p.locator("#progress-percent").textContent(), "14%");
      assert.equal(await p.locator('[data-date="2026-10-31"] .due-dot').count(), 1);
      assert.equal(await p.locator('[aria-current="date"]').textContent(), "31");
      assert.equal(await p.locator(".member-summary").count(), 4);
      assert.equal(await p.locator(".member-summary").first().locator(".member-count").textContent(), "1 / 1");
      await p.locator("#next-month").click(); assert.equal(await p.locator("#month-heading").textContent(), "2026년 11월");
      assert.equal(await p.locator('[data-date="2026-11-03"] .due-dot').count(), 1);
      await p.locator("#previous-month").click(); assert.equal(await p.locator("#month-heading").textContent(), "2026년 10월");
      assert.equal(await p.evaluate(key => localStorage.getItem(key), KEY), before);
      await p.setViewportSize({ width: 390, height: 844 });
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await fresh.close();
    });
    await check("대시보드 빈 데이터·0%/100%·팀원 없음·손상 데이터 보존", async () => {
      const fresh = await browser.newContext(), p = await fresh.newPage(); await p.goto(url + "/index.html");
      assert.equal(await p.locator("#progress-percent").textContent(), "0%");
      assert.match(await p.locator("#nearest-tasks").innerText(), /아직 등록/);
      assert.match(await p.locator("#imminent-tasks").innerText(), /없어요/);
      assert.match(await p.locator("#calendar-note").innerText(), /없어요/);
      assert.match(await p.locator("#progress-note").innerText(), /등록하면/);
      await p.evaluate(() => {
        for (const member of TeamStore.getState().data.members) TeamStore.deleteMember(member.id);
        TeamStore.addTask({ title: "전부 완료", status: "done" });
      }); await p.reload();
      assert.equal(await p.locator("#progress-percent").textContent(), "100%");
      assert.match(await p.locator("#dashboard-members").innerText(), /등록된 팀원이 없어요/);
      await p.evaluate(key => localStorage.setItem(key, "{broken"), KEY); await p.reload();
      assert.equal(await p.locator("#dashboard-message").isVisible(), true);
      assert.equal(await p.locator("#progress-percent").textContent(), "—");
      assert.equal(await p.evaluate(key => localStorage.getItem(key), KEY), "{broken");
      await fresh.close();
    });
    await check("6개 페이지 공통 셸·페이지 제목·검색 Enter 전달·등록 링크", async () => {
      const fresh = await browser.newContext(), p = await fresh.newPage();
      let commonNav;
      for (const file of ["index", "tasks", "members", "calendar", "minutes", "resources"]) {
        await p.goto(url + "/" + file + ".html");
        const nav = await p.locator(".site-nav").evaluate(el => [...el.children].map(a => [a.getAttribute("href"), a.textContent]));
        if (!commonNav) commonNav = nav; else assert.deepEqual(nav, commonNav);
        assert.equal(await p.getByRole('heading', { level: 1 }).count(), 1);
        assert.equal(await p.locator('a[aria-current="page"]').count(), 1);
        if (file === "tasks") continue;
        assert.equal(await p.locator("#shell-task-search").isEnabled(), true);
        await p.locator("#shell-task-search").fill("한국어 검색 & 검토"); await p.locator("#shell-task-search").press("Enter");
        await p.waitForURL("**/tasks.html?q=**");
        assert.equal(await p.locator("#shell-task-search").inputValue(), "한국어 검색 & 검토");
      }
      await fresh.close();
    });
    await check("검색 결과 제목·보조 정보·완료 체크·우선순위 AND 필터·빈 결과·원본 보존", async () => {
      const fresh = await browser.newContext(), p = await fresh.newPage();
      await p.clock.setFixedTime(new Date("2026-10-19T03:00:00Z")); await p.goto(url + "/tasks.html");
      await p.evaluate(() => {
        for (const input of [
          { title: "검색 완료 업무", assigneeId: "member-a", dueDate: "2026-10-19", status: "done", priority: "high" },
          { title: "검색 진행 업무", assigneeId: "member-b", dueDate: "2026-10-20", status: "doing", priority: "medium" },
          { title: "검색 미지정 업무", assigneeId: null, dueDate: null, priority: "low" },
          { title: "다른 제목", assigneeId: "member-a", dueDate: "2026-10-21", priority: "high" }
        ]) { const r = TeamStore.addTask(input); if (!r.ok) throw Error(r.error); }
      }); await p.reload();
      const before = await p.evaluate(key => localStorage.getItem(key), KEY);
      await p.locator("#shell-task-search").click();
      assert.equal(await p.locator("#search-results-section").isVisible(), false);
      assert.equal(await p.locator(".filter-chip .property-icon").count(), 3);
      await p.locator("#shell-task-search").fill("  검색  ");
      assert.equal(await p.locator("#search-results-section").isVisible(), true);
      assert.equal(await p.locator(".search-result-button").count(), 3);
      assert.equal(await p.locator(".search-result .result-check.is-complete").count(), 1);
      assert.match(await p.getByRole("button", { name: /검색 완료 업무.*목록으로 이동/ }).innerText(), /이해담 · 오늘/);
      assert.match(await p.getByRole("button", { name: /검색 미지정 업무.*목록으로 이동/ }).innerText(), /미지정 · 마감일 없음/);
      await p.locator("#filter-priority").selectOption("high");
      await p.locator("#filter-assignee").selectOption("member-a"); await p.locator("#filter-status").selectOption("done");
      assert.equal(await p.locator(".search-result-button").count(), 1); assert.equal(await p.locator(".task-item").count(), 1);
      await p.locator("#filter-priority").selectOption("low");
      assert.equal(await p.locator(".search-result-button").count(), 0);
      assert.equal(await p.locator("#search-no-results").textContent(), "일치하는 할 일이 없어요");
      assert.equal(await p.locator("#search-no-results").isVisible(), true);
      await p.locator("#reset-filters").click();
      assert.equal(await p.locator("#filter-priority").inputValue(), "");
      assert.equal(await p.locator("#search-results-section").isVisible(), false); assert.equal(await p.locator(".task-item").count(), 4);
      await p.locator("#shell-task-search").fill("검색 완료");
      const targetId = await p.locator(".search-result-button").getAttribute("data-search-task-id");
      await p.locator(".search-result-button").click();
      assert.equal(await p.locator("#search-filter-panel").isVisible(), false);
      assert.equal(await p.locator(".is-search-target").getAttribute("data-task-id"), targetId);
      assert.equal(await p.locator(".is-search-target").evaluate(el => el === document.activeElement), true);
      assert.equal(await p.evaluate(key => localStorage.getItem(key), KEY), before);
      await fresh.close();
    });
    await check("검색 결과 방향키 순환·Enter 이동·Escape 닫기·빈 결과·한글 조합", async () => {
      const fresh = await browser.newContext(), p = await fresh.newPage(); await p.goto(url + "/tasks.html");
      await p.evaluate(() => {
        TeamStore.addTask({ title: "키보드 확인 하나" }); TeamStore.addTask({ title: "키보드 확인 둘" });
      }); await p.reload(); await p.locator("#shell-task-search").fill("키보드");
      const ids = await p.locator(".search-result-button").evaluateAll(nodes => nodes.map(el => el.dataset.searchTaskId));
      const activeId = () => p.evaluate(() => document.activeElement.dataset.searchTaskId);
      await p.locator("#shell-task-search").press("ArrowDown"); assert.equal(await activeId(), ids[0]);
      await p.keyboard.press("ArrowDown"); assert.equal(await activeId(), ids[1]);
      await p.keyboard.press("ArrowDown"); assert.equal(await activeId(), ids[0]);
      await p.keyboard.press("ArrowUp"); assert.equal(await activeId(), ids[1]);
      await p.keyboard.press("Escape"); assert.equal(await p.locator("#search-filter-panel").isVisible(), false);
      assert.equal(await p.locator("#shell-task-search").evaluate(el => el === document.activeElement), true);
      await p.locator("#shell-task-search").press("ArrowUp"); assert.equal(await activeId(), ids[1]);
      await p.keyboard.press("Enter"); assert.equal(await p.locator(".is-search-target").getAttribute("data-task-id"), ids[1]);
      await p.locator("#shell-task-search").click(); await p.locator("#shell-task-search").press("Enter");
      assert.equal(await p.locator(".is-search-target").getAttribute("data-task-id"), ids[0]);
      await p.locator("#shell-task-search").fill("없는 검색어"); await p.locator("#shell-task-search").press("ArrowDown");
      assert.equal(await p.locator("#shell-task-search").evaluate(el => el === document.activeElement), true);
      await p.locator("#shell-task-search").press("Enter"); assert.equal(await p.locator("#search-filter-panel").isVisible(), true);
      await p.locator("#shell-task-search").fill("키보드");
      await p.locator("#shell-task-search").dispatchEvent("keydown", { key: "Enter", isComposing: true, bubbles: true });
      assert.equal(await p.locator("#search-filter-panel").isVisible(), true);
      await p.keyboard.press("Escape"); await fresh.close();
    });
    await check("검색 결과 안전한 문자열 출력·모바일 패널·얇은 포커스 대비", async () => {
      const fresh = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" }), p = await fresh.newPage();
      await p.goto(url + "/tasks.html"); await p.evaluate(() => {
        for (let i = 0; i < 12; i++) TeamStore.addTask({ title: "긴 검색 결과 확인 " + i });
        TeamStore.addTask({ title: '<img src=x onerror="window.searchInjection=true">' });
      }); await p.reload(); await p.locator("#shell-task-search").fill("<img");
      assert.equal(await p.locator("#search-results img").count(), 0); assert.equal(await p.evaluate(() => window.searchInjection), undefined);
      await p.locator("#shell-task-search").fill("긴 검색");
      const rect = await p.locator("#search-filter-panel").boundingBox(); assert(rect.x >= 0 && rect.x + rect.width <= 390 && rect.y + rect.height <= 844);
      assert.equal(await p.locator(".search-result-button").count(), 12);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await p.locator("#shell-task-search").press("ArrowUp"); await p.keyboard.press("Enter");
      const target = await p.locator(".is-search-target").boundingBox();
      assert(target.y >= 0 && target.y + target.height <= 844);
      await p.locator("#new-task").click();
      const color = await p.locator("#task-title").evaluate(el => getComputedStyle(el).outlineColor);
      const luminance = rgb => {
        const c = rgb.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
        return c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
      };
      const ink = color.match(/\d+/g).map(Number);
      assert((luminance([247, 245, 242]) + .05) / (luminance(ink) + .05) >= 3);
      await fresh.close();
    });
    assert.deepEqual(errors, []);
    console.log("Browser suites: " + passed + " passed, 0 failed");
    await context.close();
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
