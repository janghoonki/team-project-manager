// 날짜만 다루는 순수 함수. 시각을 저장 필드에 추가하지 않습니다.
(function (global) {
  "use strict";
  const DAY = 86400000;
  const groups = [
    ["today", "오늘"], ["tomorrow", "내일"], ["week", "이번 주"],
    ["future", "이후"], ["overdue", "지난 마감"], ["undated", "마감일 없음"]
  ];
  function dayNumber(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("잘못된 날짜");
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    if (year < 1 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new Error("존재하지 않는 날짜");
    return date.getTime();
  }
  function today(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
    const value = key => parts.find(part => part.type === key).value;
    return value("year").padStart(4, "0") + "-" + value("month") + "-" + value("day");
  }
  function addDays(value, count) { return new Date(dayNumber(value) + count * DAY).toISOString().slice(0, 10); }
  function groupFor(dueDate, reference = today()) {
    if (dueDate === null) return "undated";
    const due = dayNumber(dueDate), current = dayNumber(reference);
    if (due < current) return "overdue";
    if (due === current) return "today";
    if (due === current + DAY) return "tomorrow";
    const weekday = (new Date(current).getUTCDay() + 6) % 7;
    return due <= current + (6 - weekday) * DAY ? "week" : "future";
  }
  function label(value, reference = today()) {
    if (value === null) return "미정";
    if (value === reference) return "오늘";
    if (value === addDays(reference, 1)) return "내일";
    const date = new Date(dayNumber(value));
    return (date.getUTCMonth() + 1) + "." + String(date.getUTCDate()).padStart(2, "0") + " (" + "일월화수목금토"[date.getUTCDay()] + ")";
  }
  const api = Object.freeze({ DAY, groups, dayNumber, today, addDays, groupFor, label });
  global.TeamTaskDates = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
