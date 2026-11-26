// 실행: node tests/records.browser.test.cjs (Playwright + Chrome)
// 독립 브라우저 컨텍스트만 사용하며 사용자 저장소는 건드리지 않습니다.
const { chromium } = require("playwright");
const fs = require("node:fs"), path = require("node:path"), http = require("node:http"), assert = require("node:assert/strict");
const root = path.resolve(__dirname, ".."), KEY = "team-project-manager:state";
const server = http.createServer((request, response) => {
  const file = path.resolve(root, "." + new URL(request.url, "http://localhost").pathname);
  if (!file.startsWith(root + path.sep)) { response.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404).end(); return; }
    response.setHeader("Content-Type", ({ ".html": "text/html", ".css": "text/css", ".js": "text/javascript" })[path.extname(file)] || "text/plain"); response.end(data);
  });
});
(async () => {
  let browser, context; let passed = 0; const errors = [];
  const check = async (name, action) => { await action(); passed++; console.log("PASS " + name); };
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + server.address().port;
    browser = await chromium.launch({ channel: "chrome", headless: true });
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, timezoneId: "America/Los_Angeles" });
    const page = await context.newPage(); page.on("pageerror", e => errors.push(e.message));
    await page.clock.setFixedTime(new Date("2026-10-22T03:00:00Z"));
    await page.goto(url + "/minutes.html");
    let eventId, minuteId, taskId, resourceId;
    const state = () => page.evaluate(() => TeamStore.getState().data);
    const closeDetail = async () => { const d = page.locator("dialog[open]"); if (await d.count()) await d.locator("footer").getByRole("button", { name: "닫기", exact: true }).click(); };
    await check("빈 회의록·자료실, 공통 메뉴와 단일 페이지 제목", async () => {
      for (const file of ["minutes", "resources"]) {
        await page.goto(url + "/" + file + ".html");
        assert.equal(await page.locator("#records-empty").isVisible(), true);
        assert.equal(await page.locator("h1").count(), 1); assert.equal(await page.locator(".site-nav a").count(), 6);
      }
    });
    await check("회의록 필수값, 일정 제목·날짜 불러오기, 참석자와 작성자 저장", async () => {
      await page.goto(url + "/minutes.html");
      eventId = await page.evaluate(() => TeamStore.addEvent({ title: "중간 점검 회의", date: "2026-10-21", type: "meeting" }).data.id);
      await page.locator("#new-record").click();
      await page.locator("#minute-title").fill("   "); await page.locator("#minute-dialog-submit").click();
      assert.equal((await state()).minutes.length, 0);
      await page.locator("#minute-event").selectOption(eventId);
      assert.equal(await page.locator("#minute-title").inputValue(), "중간 점검 회의"); assert.equal(await page.locator("#minute-date").inputValue(), "2026-10-21");
      await page.locator("#minute-author").selectOption("member-d");
      await page.locator('#minute-attendees input[value="member-a"]').check(); await page.locator('#minute-attendees input[value="member-d"]').check();
      await page.locator("#minute-discussion").fill("공통 디자인과 화면 간 연결을 검토했습니다.\n회의록과 자료실을 구현합니다.");
      await page.locator("#minute-decisions").fill("회의록에서 후속 업무를 등록하고 자료를 연결합니다."); await page.locator("#minute-followup").fill("자료실 화면 완성\n반응형 화면과 링크를 점검합니다.");
      await page.locator("#minute-dialog-submit").click();
      const minute = (await state()).minutes[0]; minuteId = minute.id;
      assert.equal(minute.eventId, eventId); assert.deepEqual(minute.attendeeIds, ["member-a", "member-d"]); assert.equal(minute.authorId, "member-d");
      assert.equal(await page.locator("#minute-detail").isVisible(), true);
      await page.reload(); assert.equal(await page.locator(".minute-row").count(), 1);
    });
    await check("수정 취소·초안 보호·수정 저장 시 ID와 생성시각 유지", async () => {
      const before = (await state()).minutes[0]; await page.locator(".minute-row").click();
      await page.getByRole("button", { name: "회의록 수정", exact: true }).click();
      await page.locator("#minute-title").fill("수정 중인 제목");
      page.once("dialog", d => d.dismiss()); await page.keyboard.press("Escape"); assert.equal(await page.locator("#minute-dialog").isVisible(), true);
      page.once("dialog", d => d.accept()); await page.keyboard.press("Escape"); assert.equal(await page.locator("#minute-dialog").isVisible(), false);
      assert.deepEqual((await state()).minutes[0], before);
      await page.locator(".minute-row").click(); await page.getByRole("button", { name: "회의록 수정", exact: true }).click();
      await page.locator("#minute-decisions").fill("D 담당 기능을 완성하고 통합 검증합니다."); await page.locator("#minute-dialog-submit").click();
      const after = (await state()).minutes[0]; assert.equal(after.id, before.id); assert.equal(after.createdAt, before.createdAt);
      assert.match(after.decisions, /통합 검증/); await closeDetail();
    });
    await check("회의록 내용·작성자·기간 AND 검색, 초기화와 정렬", async () => {
      await page.evaluate(() => { TeamStore.addMinute({ title: "첫 기획 회의", date: "2026-10-01", discussion: "요구사항 정리", authorId: "member-b" }); TeamStore.addMinute({ title: "추가 회의", date: "2026-11-01", discussion: "통합 검증" }); }); await page.reload();
      const raw = await page.evaluate(key => localStorage.getItem(key), KEY);
      await page.locator("#records-search").fill("공통 디자인"); assert.equal(await page.locator(".minute-row").count(), 1);
      await page.locator("#records-author").selectOption("member-b"); assert.equal(await page.locator("#records-no-results").isVisible(), true);
      await page.locator("#records-reset").click(); await page.locator("#minutes-from").fill("2026-10-20"); await page.locator("#minutes-to").fill("2026-10-31");
      assert.equal(await page.locator(".minute-row").count(), 1);
      await page.locator("#records-reset").click(); await page.locator("#records-sort").selectOption("date-asc"); assert.equal(await page.locator(".minute-title").first().textContent(), "첫 기획 회의");
      assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), raw);
    });
    await check("후속 할 일 등록, 출처 회의록과 담당자·마감일, 진행 상태 연동", async () => {
      await page.goto(url + "/minutes.html?id=" + minuteId);
      await page.getByRole("button", { name: "＋ 할 일로 등록", exact: true }).click();
      assert.equal(await page.locator("#followup-title").inputValue(), "자료실 화면 완성");
      await page.locator("#followup-assignee").selectOption("member-d"); await page.locator("#followup-date").fill("2026-10-30"); await page.locator("#followup-priority").selectOption("high");
      await page.locator("#followup-dialog-submit").dblclick();
      const tasks = (await state()).tasks; assert.equal(tasks.length, 1); taskId = tasks[0].id;
      assert.equal(tasks[0].sourceMinuteId, minuteId); assert.equal(tasks[0].assigneeId, "member-d"); assert.equal(tasks[0].dueDate, "2026-10-30");
      await page.goto(url + "/tasks.html?id=" + taskId); assert.equal(await page.locator("#task-dialog").isVisible(), true);
      assert.match(await page.locator("#task-connections").innerText(), /출처 회의록/); await page.keyboard.press("Escape");
      await page.locator(".task-check").click();
      await page.goto(url + "/minutes.html?id=" + minuteId); assert.match(await page.locator("#minute-detail-body").innerText(), /완료/); await closeDetail();
    });
    await check("자료 필수값·위험한 URL 차단, 업무와 회의록 연결 등록", async () => {
      await page.goto(url + "/resources.html?action=new&minuteId=" + minuteId + "&taskId=" + taskId);
      assert.equal(await page.locator("#resource-minute").inputValue(), minuteId); assert.equal(await page.locator("#resource-task").inputValue(), taskId);
      await page.locator("#resource-title").fill("최종 발표 자료"); await page.locator("#resource-category").selectOption("slide"); await page.locator("#resource-author").selectOption("member-d");
      await page.locator("#resource-url").fill("javascript:alert(1)"); await page.locator("#resource-dialog-submit").click(); assert.equal((await state()).resources.length, 0);
      await page.locator("#resource-url").fill("https://example.com/presentation"); await page.locator("#resource-description").fill("화면별 기능과 시연 순서를 정리한 발표 자료입니다."); await page.locator("#resource-dialog-submit").click();
      const resource = (await state()).resources[0]; resourceId = resource.id; assert.equal(resource.taskId, taskId); assert.equal(resource.minuteId, minuteId);
      await closeDetail(); assert.equal(await page.locator(".resource-card").count(), 1);
      const a = page.locator(".resource-title"); assert.equal(await a.getAttribute("target"), "_blank"); assert.equal(await a.getAttribute("rel"), "noopener noreferrer");
      await page.reload(); assert.equal(await page.locator(".resource-card").count(), 1);
    });
    await check("자료 수정·종류·등록자·링크 검색 AND 조건과 연결 필터", async () => {
      await page.locator(".resource-detail-button").click(); await page.getByRole("button", { name: "자료 수정", exact: true }).click();
      const before = (await state()).resources[0]; await page.locator("#resource-description").fill("최종 발표와 시연 순서"); await page.locator("#resource-dialog-submit").click();
      const after = (await state()).resources[0]; assert.equal(after.id, before.id); assert.equal(after.createdAt, before.createdAt); await closeDetail();
      await page.evaluate(() => TeamStore.addResource({ title: "MDN 문서", url: "https://developer.mozilla.org/", category: "reference", authorId: "member-b" })); await page.reload();
      const raw = await page.evaluate(key => localStorage.getItem(key), KEY);
      await page.locator('[data-category="slide"]').click(); await page.locator("#records-search").fill("example.com"); assert.equal(await page.locator(".resource-card").count(), 1);
      await page.locator("#records-author").selectOption("member-b"); assert.equal(await page.locator("#records-no-results").isVisible(), true);
      await page.locator("#records-reset").click(); assert.equal(await page.locator(".resource-card").count(), 2);
      assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), raw);
      await page.goto(url + "/resources.html?taskId=" + taskId); assert.equal(await page.locator(".resource-card").count(), 1); assert.equal(await page.locator("#resource-context").isVisible(), true);
      await page.getByRole("button", { name: "연결 필터 해제" }).click(); assert.equal(await page.locator(".resource-card").count(), 2);
    });
    await check("할 일 상세·회의록 상세·캘린더에서 연결 결과와 작성 완료 표시", async () => {
      await page.goto(url + "/tasks.html?id=" + taskId); assert.match(await page.locator("#task-connections").innerText(), /최종 발표 자료/); await page.keyboard.press("Escape");
      assert.match(await page.locator(".task-row-connections").innerText(), /자료 1/);
      await page.goto(url + "/minutes.html?id=" + minuteId); assert.match(await page.locator("#minute-detail-body").innerText(), /최종 발표 자료/); await closeDetail();
      await page.goto(url + "/calendar.html?eventId=" + eventId); assert.match(await page.locator("#calendar-minute-links").innerText(), /회의록 작성 완료/);
      await page.locator(".meeting-link-actions a").click();
      await page.waitForURL(url + "/minutes.html?id=" + encodeURIComponent(minuteId));
      await page.locator("#minute-detail").waitFor({ state: "visible" });
      await closeDetail();
    });
    await check("쓰기 실패 시 입력·기존 데이터 보존, 재시도 후 성공", async () => {
      await page.goto(url + "/resources.html?id=" + resourceId); await page.getByRole("button", { name: "자료 수정", exact: true }).click(); await page.locator("#resource-title").fill("저장 재시도 자료");
      const raw = await page.evaluate(key => localStorage.getItem(key), KEY);
      await page.evaluate(() => { window.originalSetItem = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw Error("quota"); }; });
      await page.locator("#resource-dialog-submit").click(); assert.equal(await page.locator("#resource-dialog").isVisible(), true); assert.equal(await page.locator("#resource-title").inputValue(), "저장 재시도 자료");
      assert.match(await page.locator("#resource-dialog-error").innerText(), /저장하지 못/); assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), raw);
      await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; }); await page.locator("#resource-dialog-submit").click(); await closeDetail();
      await page.goto(url + "/minutes.html"); await page.locator("#new-record").click(); await page.locator("#minute-title").fill("실패 보존 회의"); await page.locator("#minute-discussion").fill("작성 중 내용");
      await page.evaluate(() => { window.originalSetItem = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw Error("quota"); }; });
      await page.locator("#minute-dialog-submit").click(); assert.equal(await page.locator("#minute-title").inputValue(), "실패 보존 회의"); assert.equal(await page.locator("#minute-dialog-error").isVisible(), true);
      await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; }); page.once("dialog", d => d.accept()); await page.keyboard.press("Escape");
    });
    await check("삭제 취소·확정과 자료·회의록·후속 업무 독립 보존", async () => {
      await page.goto(url + "/resources.html?id=" + resourceId); page.once("dialog", d => d.dismiss()); await page.getByRole("button", { name: "삭제", exact: true }).click(); assert.equal((await state()).resources.length, 2);
      page.once("dialog", d => d.accept()); await page.getByRole("button", { name: "삭제", exact: true }).click(); assert.equal((await state()).resources.length, 1); assert.equal((await state()).tasks.length, 1);
      await page.evaluate(({ minuteId, taskId }) => TeamStore.addResource({ title: "연결 보존 자료", url: "https://example.com/keep", minuteId, taskId }), { minuteId, taskId });
      await page.goto(url + "/minutes.html?id=" + minuteId); page.once("dialog", d => d.accept()); await page.getByRole("button", { name: "삭제", exact: true }).click();
      const result = await state(); assert.equal(result.tasks[0].sourceMinuteId, null); assert.equal(result.resources.find(row => row.title === "연결 보존 자료").minuteId, null);
      assert.equal(result.resources.find(row => row.title === "연결 보존 자료").taskId, taskId);
    });
    await check("캘린더에서 회의록 연결, 일정 등록·수정·삭제 즉시 반영", async () => {
      const title = "캘린더 연동 점검 회의", revisedTitle = "연동 일정 수정";
      const date = "2026-10-22";
      const connections = page.locator("#calendar-minute-links");
      const meeting = connections.locator(".meeting-link-list li").filter({ has: page.getByText(title, { exact: true }) });
      const revisedMeeting = connections.locator(".meeting-link-list li").filter({ has: page.getByText(revisedTitle, { exact: true }) });

      await page.goto(url + "/calendar.html");
      await page.locator("#add-event").click();
      await page.locator("#event-title").fill(title);
      await page.locator("#event-date").fill(date);
      await page.locator("#save-event").click();
      await meeting.waitFor({ state: "visible", timeout: 5000 });
      const savedEvent = (await state()).events.find(event => event.title === title);
      assert.ok(savedEvent);

      await meeting.getByRole("link", { name: "회의록 작성", exact: true }).click();
      await page.waitForURL(url + "/minutes.html?eventId=" + encodeURIComponent(savedEvent.id));
      assert.equal(await page.locator("#minute-title").inputValue(), title);
      assert.equal(await page.locator("#minute-date").inputValue(), date);
      await page.locator("#minute-discussion").fill("캘린더에서 직접 등록한 회의 일정입니다.");
      await page.locator("#minute-dialog-submit").click();
      await page.locator("#minute-detail").waitFor({ state: "visible" });
      const linkedMinute = (await state()).minutes.find(minute => minute.eventId === savedEvent.id);
      assert.ok(linkedMinute);

      await page.goto(url + "/calendar.html");
      assert.match(await meeting.innerText(), /회의록 작성 완료/);
      await page.getByRole("button", { name: title + " 수정", exact: true }).click();
      await page.locator("#event-title").fill(revisedTitle);
      await page.locator("#save-event").click();
      assert.match(await revisedMeeting.innerText({ timeout: 5000 }), /회의록 작성 완료/);
      assert.equal(await revisedMeeting.getByRole("link", { name: title + " 보기", exact: true }).count(), 1);
      assert.equal(await meeting.count(), 0);

      await page.getByRole("button", { name: revisedTitle + " 삭제", exact: true }).click();
      await page.locator("#confirm-delete").click();
      await revisedMeeting.waitFor({ state: "detached", timeout: 5000 });
      const remaining = await state();
      assert.equal(remaining.events.some(event => event.id === savedEvent.id), false);
      assert.equal(remaining.minutes.find(minute => minute.id === linkedMinute.id).eventId, null);
    });
    await check("키보드 포커스 순환·Escape·모바일 360px과 긴 문자열·스크립트 출력 방어", async () => {
      await page.goto(url + "/minutes.html"); await page.evaluate(() => TeamStore.addMinute({ title: '<img src=x onerror="window.injected=true">', date: "2026-10-22", discussion: "긴문자".repeat(100) })); await page.reload();
      assert.equal(await page.locator(".minutes-list img").count(), 0); assert.equal(await page.evaluate(() => window.injected), undefined);
      await page.locator("#new-record").click(); await page.locator("#minute-dialog [data-close]").first().focus(); await page.keyboard.press("Shift+Tab");
      assert.equal(await page.locator("#minute-dialog-submit").evaluate(el => el === document.activeElement), true); await page.keyboard.press("Tab");
      assert.equal(await page.locator("#minute-dialog [data-close]").first().evaluate(el => el === document.activeElement), true); await page.keyboard.press("Escape");
      assert.equal(await page.locator("#new-record").evaluate(el => el === document.activeElement), true);
      await page.setViewportSize({ width: 360, height: 800 });
      for (const file of ["minutes", "resources"]) {
        await page.goto(url + "/" + file + ".html"); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await page.locator("#new-record").click(); const box = await page.locator("dialog[open]").boundingBox(); assert(box.x >= 0 && box.x + box.width <= 360);
        await page.keyboard.press("Escape");
      }
    });
    await check("손상 데이터 원본 보존, 오류와 다시 읽기·등록 비활성화", async () => {
      await page.evaluate(key => localStorage.setItem(key, "{broken"), KEY);
      for (const file of ["minutes", "resources"]) {
        await page.goto(url + "/" + file + ".html"); assert.equal(await page.locator("#new-record").isDisabled(), true);
        assert.equal(await page.locator("#records-retry").isVisible(), true); assert.match(await page.locator("#records-message").innerText(), /원본을 보존/);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), KEY), "{broken");
      }
    });
    // 미리보기는 테스트 컨텍스트에만 샘플을 넣습니다. 실제 앱은 빈 목록으로 시작합니다.
    if (process.env.RECORDS_SCREENSHOTS) {
      fs.mkdirSync(process.env.RECORDS_SCREENSHOTS, { recursive: true });
      await page.evaluate(key => localStorage.removeItem(key), KEY); await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto(url + "/minutes.html");
      await page.evaluate(() => {
        const event = TeamStore.addEvent({ title: "화면 구현 중간 점검", date: "2026-10-21", type: "meeting", time: "19:00" }).data;
        const specs = [
          ["화면 구현 중간 점검", "2026-10-21", "각자 구현한 화면을 함께 살펴보고, 화면 사이의 데이터 연결을 점검했습니다.", "회의록과 자료실을 공통 저장 함수에 연결합니다.", "member-d"],
          ["공통 디자인과 데이터 구조 논의", "2026-10-15", "페이지별 메뉴와 색상을 통일하고 팀원, 할 일, 일정의 데이터 규칙을 정리했습니다.", "공통 셸과 데이터 규칙 v1을 적용합니다.", "member-b"],
          ["프로젝트 시작 · 역할 분담", "2026-10-08", "프로젝트의 주요 기능과 역할을 정하고 진행 일정을 계획했습니다.", "A 대시보드·팀원 / B 할 일 / C 일정 / D 회의록·자료실", "member-a"]
        ];
        const minutes = specs.map(([title,date,discussion,decisions,authorId], i) => TeamStore.addMinute({ title,date,discussion,decisions,authorId, attendeeIds: ["member-a","member-b","member-c","member-d"], followUpNotes: i ? "" : "자료실 반응형 화면 점검", eventId: i ? null : event.id }).data);
        const task = TeamStore.addTask({ title: "자료실 반응형 화면 점검", sourceMinuteId: minutes[0].id, assigneeId: "member-d", dueDate: "2026-10-28" }).data;
        TeamStore.addTask({ title: "공통 메뉴 연결 확인", sourceMinuteId: minutes[0].id, status: "done" });
        for (const input of [
          { title: "프로젝트 화면 설계서", category: "document", url: "https://docs.google.com/", description: "화면별 구성과 사용자 흐름을 정리한 설계 문서입니다.", authorId: "member-a" },
          { title: "중간 발표 자료", category: "slide", url: "https://slides.google.com/", description: "프로젝트 소개, 구현 현황과 다음 계획을 공유합니다.", authorId: "member-d", minuteId: minutes[0].id },
          { title: "MDN · JavaScript 참고 문서", category: "reference", url: "https://developer.mozilla.org/ko/", description: "DOM 조작과 브라우저 저장소 구현을 위한 참고 자료입니다.", authorId: "member-b", taskId: task.id },
          { title: "팀 프로젝트 GitHub", category: "repository", url: "https://github.com/janghoonki/team-project-manager", description: "팀원들과 코드를 공유하고 변경 내용을 검토하는 저장소입니다.", authorId: "member-b" }
        ]) TeamStore.addResource(input);
      });
      for (const file of ["minutes", "resources"]) {
        await page.goto(url + "/" + file + ".html"); await page.screenshot({ path: path.join(process.env.RECORDS_SCREENSHOTS, file + "-desktop.png"), fullPage: true });
        await page.setViewportSize({ width: 390, height: 844 }); await page.screenshot({ path: path.join(process.env.RECORDS_SCREENSHOTS, file + "-mobile.png"), fullPage: true }); await page.setViewportSize({ width: 1440, height: 1000 });
      }
      await page.goto(url + "/minutes.html"); await page.locator(".minute-row").first().click(); await page.screenshot({ path: path.join(process.env.RECORDS_SCREENSHOTS, "minute-detail.png"), fullPage: true });
    }
    assert.deepEqual(errors, []); console.log("D browser suites: " + passed + " passed, 0 failed");
  } finally { if (context) await context.close(); if (browser) await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
