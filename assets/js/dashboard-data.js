// 담당: A 영역. 대시보드 표시용 순수 계산만 수행하며 저장하지 않습니다.
(function (global) {
  "use strict";
  const dates = global.TeamTaskDates || (typeof require === "function" ? require("./task-dates.js") : null);
  function monthStart(value) { dates.dayNumber(value); return value.slice(0, 7) + "-01"; }
  function moveMonth(value, offset) {
    const date = new Date(dates.dayNumber(monthStart(value)));
    date.setUTCMonth(date.getUTCMonth() + offset);
    if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return monthStart(value);
    return date.toISOString().slice(0, 10);
  }
  function calendar(value) {
    const first = monthStart(value), date = new Date(dates.dayNumber(first));
    const offset = (date.getUTCDay() + 6) % 7;
    const last = new Date(date.getTime()); last.setUTCMonth(last.getUTCMonth() + 1, 0);
    const count = last.getUTCDate();
    return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, i) => {
      const day = i - offset + 1;
      return day < 1 || day > count ? null : first.slice(0, 8) + String(day).padStart(2, "0");
    });
  }
  function byDeadline(a, b) {
    if (a.dueDate !== b.dueDate) {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    }
    return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
  }
  function summarize(state, reference = dates.today()) {
    const sorted = [...state.tasks].sort(byDeadline);
    const counts = { todo: 0, doing: 0, done: 0 };
    state.tasks.forEach(task => { counts[task.status]++; });
    const current = dates.dayNumber(reference);
    return {
      nearest: sorted.slice(0, 5),
      // 오늘(D+0)부터 D+3까지, 지난 마감·완료·날짜 없음은 제외합니다.
      imminent: sorted.filter(task => task.status !== "done" && task.dueDate &&
        dates.dayNumber(task.dueDate) >= current && dates.dayNumber(task.dueDate) <= current + 3 * dates.DAY),
      counts, total: state.tasks.length,
      percent: state.tasks.length ? Math.round(counts.done / state.tasks.length * 100) : 0,
      members: state.members.map(member => {
        const assigned = state.tasks.filter(task => task.assigneeId === member.id);
        return { ...member, total: assigned.length, done: assigned.filter(task => task.status === "done").length };
      })
    };
  }
  const api = Object.freeze({ monthStart, moveMonth, calendar, byDeadline, summarize });
  global.TeamDashboardData = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
