// 담당: A · 이해담. TeamStore.getState()로 읽기만 하며 저장 API를 호출하지 않습니다.
(function () {
  "use strict";
  const $ = id => document.getElementById(id), dates = window.TeamTaskDates, data = window.TeamDashboardData;
  let state = null, month = data.monthStart(dates.today()), timer;
  const node = (tag, className, text = "") => {
    const el = document.createElement(tag); el.className = className; el.textContent = text; return el;
  };
  const initials = name => Array.from(name).map(letter => {
    const value = letter.charCodeAt(0) - 0xac00;
    return value >= 0 && value <= 11171 ? "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(value / 588)] : letter.toUpperCase();
  }).slice(0, 3).join("");
  function empty(list, text) { list.append(node("li", "widget-empty", text)); }
  function calendar() {
    const reference = dates.today(), grid = $("dashboard-calendar"), tasks = state?.tasks || [], counts = new Map();
    tasks.forEach(task => { if (task.dueDate) counts.set(task.dueDate, (counts.get(task.dueDate) || 0) + 1); });
    $("month-heading").textContent = Number(month.slice(0, 4)) + "년 " + Number(month.slice(5, 7)) + "월";
    $("previous-month").disabled = month === "0001-01-01"; $("next-month").disabled = month === "9999-12-01";
    grid.replaceChildren(); grid.setAttribute("role", "table"); grid.setAttribute("aria-label", $("month-heading").textContent + " 마감 달력");
    const header = node("div", "calendar-week"); header.setAttribute("role", "row");
    [..."월화수목금토일"].forEach(day => { const el = node("span", "", day); el.setAttribute("role", "columnheader"); header.append(el); });
    grid.append(header);
    const days = data.calendar(month);
    for (let i = 0; i < days.length; i += 7) {
      const row = node("div", "calendar-week"); row.setAttribute("role", "row");
      days.slice(i, i + 7).forEach(value => {
        const cell = node("div", "calendar-cell"); cell.setAttribute("role", "cell");
        if (value) {
          cell.dataset.date = value;
          const day = node("time", "calendar-day", Number(value.slice(8)).toString()); day.dateTime = value;
          if (value === reference) { day.classList.add("is-today"); day.setAttribute("aria-current", "date"); }
          const count = counts.get(value) || 0;
          cell.setAttribute("aria-label", value + (value === reference ? " 오늘" : "") + (count ? ", 마감 " + count + "개" : ""));
          cell.append(day);
          if (count) { const dot = node("span", "due-dot"); dot.setAttribute("aria-hidden", "true"); cell.append(dot); }
        }
        row.append(cell);
      }); grid.append(row);
    }
    const inMonth = tasks.filter(task => task.dueDate?.slice(0, 7) === month.slice(0, 7)).length;
    $("calendar-note").textContent = state ? (inMonth ? "● 마감일이 있는 날짜 · " + inMonth + "개" : "이번 달 마감 일정이 없어요.") : "저장 데이터를 읽을 수 없어요.";
  }
  function taskList(list, tasks, compact = false) {
    list.replaceChildren();
    if (!tasks.length) { empty(list, compact ? "3일 이내 마감인 할 일이 없어요." : "아직 등록한 할 일이 없어요."); return; }
    tasks.forEach(task => {
      const row = node("li", compact ? "imminent-row" : "nearest-row");
      const title = node("a", "widget-task-title", task.title); title.title = task.title;
      title.href = "tasks.html?q=" + encodeURIComponent(task.title);
      if (task.status === "done") title.classList.add("is-done");
      const due = node(task.dueDate ? "time" : "span", "widget-due", dates.label(task.dueDate));
      if (task.dueDate) due.dateTime = task.dueDate;
      if ([dates.today(), dates.addDays(dates.today(), 1)].includes(task.dueDate)) due.classList.add("is-near");
      if (compact) row.append(title, due);
      else {
        const check = node("span", "display-check" + (task.status === "done" ? " is-done" : ""), task.status === "done" ? "✓" : "");
        check.setAttribute("role", "img"); check.setAttribute("aria-label", { todo: "예정", doing: "진행 중", done: "완료" }[task.status]);
        row.append(check, title, due);
      }
      list.append(row);
    });
  }
  function render() {
    const result = window.TeamStore?.getState(), message = $("dashboard-message");
    $("dashboard-today").textContent = dates.today().replaceAll("-", ". ");
    $("dashboard-today").dateTime = dates.today();
    message.hidden = !!result?.ok;
    if (!result?.ok) {
      state = null; message.textContent = result?.error || "저장 데이터를 읽을 수 없습니다."; calendar();
      for (const id of ["nearest-tasks", "imminent-tasks", "dashboard-members", "dashboard-progress"]) {
        $(id).replaceChildren(); empty($(id), "저장 데이터를 읽을 수 없어요.");
      }
      $("nearest-count").textContent = ""; $("progress-percent").textContent = "—";
      $("project-progress").removeAttribute("value"); $("project-progress").textContent = "조회 불가";
      $("progress-note").textContent = "데이터를 확인한 후 다시 열어 주세요.";
      for (const id of ["total", "doing", "done", "imminent"]) $("metric-" + id).textContent = "—";
      $("dashboard-project").textContent = "프로젝트 정보를 읽을 수 없어요.";
      $("dashboard-deadline").textContent = ""; return;
    }
    state = result.data; const summary = data.summarize(state); calendar();
    $("dashboard-project").textContent = state.project.name + " · 팀원 " + state.members.length + "명";
    const deadline = state.project.deadline;
    $("dashboard-deadline").textContent = deadline ? "최종 마감 " + deadline.replaceAll("-", ". ") : "최종 마감일 미정";
    for (const [id, count] of [["total", summary.total], ["doing", summary.counts.doing], ["done", summary.counts.done], ["imminent", summary.imminent.length]]) $("metric-" + id).textContent = count;
    $("nearest-count").textContent = "(" + String(summary.nearest.length).padStart(2, "0") + ")";
    taskList($("nearest-tasks"), summary.nearest); taskList($("imminent-tasks"), summary.imminent, true);
    const members = $("dashboard-members"); members.replaceChildren();
    if (!summary.members.length) empty(members, "등록된 팀원이 없어요.");
    summary.members.forEach(member => {
      const row = node("li", "member-summary"), avatar = node("span", "initial-avatar", initials(member.name));
      avatar.setAttribute("aria-hidden", "true");
      const name = node("span", "member-name", member.name), count = node("span", "member-count", member.done + " / " + member.total);
      count.setAttribute("aria-label", "완료 " + member.done + "개 / 전체 " + member.total + "개");
      row.append(avatar, name, count); members.append(row);
    });
    const progress = $("dashboard-progress"); progress.replaceChildren();
    for (const [key, label] of [["todo", "예정"], ["doing", "진행 중"], ["done", "완료"]]) {
      const row = node("li", "progress-row" + (key === "doing" ? " is-active" : "")); row.dataset.status = key;
      row.append(node("span", "progress-status-icon", { todo: "○", doing: "◷", done: "✓" }[key]),
        node("span", "", label), node("span", "progress-count", summary.counts[key] + "개")); progress.append(row);
    }
    $("progress-percent").textContent = summary.percent + "%";
    $("project-progress").value = summary.percent; $("project-progress").textContent = summary.percent + "%";
    $("progress-note").textContent = summary.total ? "전체 " + summary.total + "개 중 " + summary.counts.done + "개 완료" : "할 일을 등록하면 진행률이 표시돼요.";
  }
  $("previous-month").addEventListener("click", () => { month = data.moveMonth(month, -1); calendar(); });
  $("next-month").addEventListener("click", () => { month = data.moveMonth(month, 1); calendar(); });
  window.addEventListener("storage", event => { if (event.key === null || event.key === window.TeamStore?.STORAGE_KEY) render(); });
  function midnight() {
    clearTimeout(timer);
    const next = dates.dayNumber(dates.addDays(dates.today(), 1)) - 9 * 3600000;
    timer = setTimeout(() => { render(); midnight(); }, Math.max(100, next - Date.now() + 50));
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { render(); midnight(); } });
  window.addEventListener("pageshow", render); render(); midnight();
})();
