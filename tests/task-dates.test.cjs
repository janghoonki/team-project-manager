const test = require("node:test");
const assert = require("node:assert/strict");
const dates = require("../assets/js/task-dates.js");
test("한국 시간 자정 전후: UTC 날짜가 같아도 오늘이 바뀜", () => {
  assert.equal(dates.today(new Date("2026-10-19T14:59:59.999Z")), "2026-10-19");
  assert.equal(dates.today(new Date("2026-10-19T15:00:00.000Z")), "2026-10-20");
});
test("오늘·내일·일요일까지 이번 주·이후·지난 마감·날짜 없음은 중복 없이 분류", () => {
  const today = "2026-10-19";
  for (const [value, group] of [
    [today, "today"], ["2026-10-20", "tomorrow"], ["2026-10-21", "week"],
    ["2026-10-25", "week"], ["2026-10-26", "future"], ["2026-10-18", "overdue"], [null, "undated"]
  ]) assert.equal(dates.groupFor(value, today), group);
});
test("일요일 다음 날은 이번 주가 아닌 내일, 화요일은 이후", () => {
  assert.equal(dates.groupFor("2026-10-26", "2026-10-25"), "tomorrow");
  assert.equal(dates.groupFor("2026-10-27", "2026-10-25"), "future");
});
test("월말·연말·윤년을 날짜만으로 계산", () => {
  assert.equal(dates.addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(dates.addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(dates.addDays("2028-02-29", 1), "2028-03-01");
  assert.equal(dates.addDays("2026-02-28", 1), "2026-03-01");
  assert.equal(dates.groupFor("2027-01-01", "2026-12-31"), "tomorrow");
});
test("지난 마감과 날짜 없음의 표시, 오늘·내일의 상대 문구", () => {
  assert.equal(dates.label(null, "2026-10-19"), "미정");
  assert.equal(dates.label("2026-10-19", "2026-10-19"), "오늘");
  assert.equal(dates.label("2026-10-20", "2026-10-19"), "내일");
  assert.equal(dates.label("2026-10-18", "2026-10-19"), "10.18 (일)");
});
test("존재하지 않는 날짜를 임의 보정하지 않음, 1~99년도 보존", () => {
  for (const value of ["2026-02-29", "2026-04-31", "", "0000-01-01"]) assert.throws(() => dates.dayNumber(value));
  assert.equal(dates.addDays("0001-01-01", 1), "0001-01-02");
});
