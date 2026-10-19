const test = require("node:test"), assert = require("node:assert/strict");
const data = require("../assets/js/dashboard-data.js");
const task = (id, dueDate, status = "todo", assigneeId = "a") => ({ id, title: id, dueDate, status, assigneeId, createdAt: "2026-10-01T00:00:00Z" });
test("월 이동: 연말·연초, 윤년·평년, 저장 날짜 범위", () => {
  assert.equal(data.moveMonth("2026-12-31", 1), "2027-01-01");
  assert.equal(data.moveMonth("2027-01-31", -1), "2026-12-01");
  assert.equal(data.moveMonth("2028-03-31", -1), "2028-02-01");
  assert.equal(data.moveMonth("0001-01-01", -1), "0001-01-01");
  assert.equal(data.moveMonth("9999-12-31", 1), "9999-12-01");
});
test("월간 달력: 월요일 시작·빈 칸·월별 일수·6주, 1년도 보존", () => {
  for (const [month, count] of [["2026-02-01", 28], ["2028-02-01", 29], ["2026-10-01", 31], ["2026-04-01", 30], ["0001-01-01", 31]]) {
    const cells = data.calendar(month), days = cells.filter(Boolean);
    assert.equal(cells.length % 7, 0); assert.equal(days.length, count);
    assert.equal(days[0], month); assert.equal(days.at(-1), month.slice(0, 8) + count);
  }
  assert.equal(data.calendar("2026-10-01").indexOf("2026-10-01"), 3);
  assert.equal(data.calendar("2026-03-01").length, 42);
});
test("3일 이내: 오늘~D+3 포함, 과거·D+4·완료·무기한 제외, 월 경계", () => {
  const state = { members: [], tasks: [task("past", "2026-10-30"), task("today", "2026-10-31"), task("tomorrow", "2026-11-01"),
    task("three", "2026-11-03"), task("four", "2026-11-04"), task("done", "2026-11-01", "done"), task("none", null)] };
  assert.deepEqual(data.summarize(state, "2026-10-31").imminent.map(row => row.id), ["today", "tomorrow", "three"]);
});
test("진행률: 빈 데이터 0%, 전부 예정 0%, 완료 100%, 반올림", () => {
  for (const [tasks, expected] of [[[], 0], [[task("a", null)], 0], [[task("a", null, "done")], 100],
    [[task("a", null, "done"), task("b", null), task("c", null, "doing")], 33]]) {
    const result = data.summarize({ members: [], tasks }, "2026-10-19");
    assert.equal(result.percent, expected); assert.equal(result.total, tasks.length);
    assert.equal(result.counts.todo + result.counts.doing + result.counts.done, tasks.length);
  }
});
test("내 할 일: 마감 오름차순 5개, 완료도 포함, 무기한은 뒤, 원본 배열 불변", () => {
  const tasks = [task("none", null), task("b", "2026-10-20"), task("a", "2026-10-20", "done"),
    task("past", "2026-10-18"), task("future", "2026-11-01"), task("c", "2026-10-21"), task("d", "2026-10-22")];
  const state = { members: [], tasks }, before = JSON.stringify(state);
  assert.deepEqual(data.summarize(state, "2026-10-19").nearest.map(row => row.id), ["past", "a", "b", "c", "d"]);
  assert.equal(JSON.stringify(state), before);
});
test("팀원별 집계: 미지정도 전체 진행률에 포함, 무업무 팀원 0/0", () => {
  const result = data.summarize({ members: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
    tasks: [task("a", null, "done"), task("b", null, "doing"), task("c", null, "done", null)] }, "2026-10-19");
  assert.deepEqual(result.members.map(member => [member.id, member.done, member.total]), [["a", 1, 2], ["b", 0, 0]]);
  assert.equal(result.percent, 67);
});
test("모든 데이터가 비었을 때 위젯별 목록과 수치가 안전한 기본값", () => {
  const result = data.summarize({ tasks: [], members: [] }, "2026-10-19");
  assert.deepEqual(result, { nearest: [], imminent: [], members: [], counts: { todo: 0, doing: 0, done: 0 }, total: 0, percent: 0 });
});
