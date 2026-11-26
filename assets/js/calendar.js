// 담당: C · 이지원. 저장은 TeamStore로만 처리합니다.
(function () {
  "use strict";
  const pad = number => String(number).padStart(2, "0");
  function dateKey(year, month, day) {
    return String(year).padStart(4, "0") + "-" + pad(month) + "-" + pad(day);
  }
  function calendarDate(key) {
    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(0, 0, 0, 0);
    return date;
  }
  function daysInMonth(year, month) {
    return calendarDate(dateKey(year, month + 1, 0)).getUTCDate();
  }
  function todayInSeoul(now = new Date()) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(now);
    const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
    return values.year.padStart(4, "0") + "-" + values.month + "-" + values.day;
  }
  function shiftMonth(key, delta) {
    const [year, month, day] = key.split("-").map(Number);
    const index = (year - 1) * 12 + month - 1 + delta;
    if (index < 0 || index >= 9999 * 12) return key;
    const nextYear = Math.floor(index / 12) + 1;
    const nextMonth = index % 12 + 1;
    return dateKey(nextYear, nextMonth, Math.min(day, daysInMonth(nextYear, nextMonth)));
  }
  // 날짜만 있는 값은 UTC의 달력 날짜로 계산해 브라우저 시차의 영향을 피합니다.
  function collectItems(state) {
    const items = state.events.map(event => ({ ...event, key: "event:" + event.id, kind: "event" }));
    const names = new Map(state.members.map(member => [member.id, member.name]));
    state.tasks.filter(task => task.dueDate).forEach(task => items.push({
      ...task, key: "task:" + task.id, kind: "task", date: task.dueDate,
      assigneeName: names.get(task.assigneeId) || "미지정"
    }));
    if (state.project.deadline) items.push({
      ...state.project, key: "project:" + state.project.id, kind: "project",
      date: state.project.deadline, title: state.project.name + " 최종 마감"
    });
    return items.sort((a, b) => a.date.localeCompare(b.date) ||
      (a.time || "").localeCompare(b.time || "") || a.key.localeCompare(b.key));
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { dateKey, calendarDate, daysInMonth, todayInSeoul, shiftMonth, collectItems };
  }
  if (typeof document === "undefined") return;

  const $ = id => document.getElementById(id);
  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
  const eventTypes = { meeting: "회의", presentation: "발표", deadline: "제출", other: "기타" };
  const taskStatuses = { todo: "예정", doing: "진행 중", done: "완료" };
  let selected = todayInSeoul();
  let filter = "all";
  let state = null;
  let editingId = null;
  let deletingId = null;
  let busy = false;
  const form = $("event-form");
  const dialog = $("event-dialog");
  const deleteDialog = $("delete-dialog");

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function notify(text, error = false) {
    $("page-message").textContent = text;
    $("page-message").classList.toggle("error", error);
    $("page-message").hidden = false;
  }
  function kindLabel(item) {
    return item.kind === "event" ? eventTypes[item.type] : item.kind === "task" ? "할 일 마감" : "최종 마감";
  }
  function filteredItems() {
    return state ? collectItems(state).filter(item => filter === "all" || item.kind === filter) : [];
  }
  function render() {
    const [year, month] = selected.split("-").map(Number);
    const today = todayInSeoul();
    $("month-title").textContent = year + "년 " + month + "월";
    $("prev-month").disabled = year === 1 && month === 1;
    $("next-month").disabled = year === 9999 && month === 12;
    const all = state ? collectItems(state) : [];
    const monthKey = selected.slice(0, 7);
    $("event-count").textContent = state ? all.filter(item => item.kind === "event" && item.date.startsWith(monthKey)).length + "개" : "—";
    $("task-count").textContent = state ? all.filter(item => item.kind === "task" && item.date.startsWith(monthKey)).length + "개" : "—";
    $("project-deadline").textContent = state ? state.project.deadline || "미정" : "—";
    const itemsByDate = new Map();
    filteredItems().forEach(item => {
      if (!itemsByDate.has(item.date)) itemsByDate.set(item.date, []);
      itemsByDate.get(item.date).push(item);
    });
    const fragment = document.createDocumentFragment();
    // 공통 대시보드와 동일하게 월요일을 한 주의 시작으로 표시합니다.
    const offset = (calendarDate(dateKey(year, month, 1)).getUTCDay() + 6) % 7;
    const count = daysInMonth(year, month);
    const cells = Math.ceil((offset + count) / 7) * 7;
    for (let index = 0; index < cells; index++) {
      const day = index - offset + 1;
      if (day < 1 || day > count) {
        const empty = node("div", "day-cell is-empty");
        empty.setAttribute("aria-hidden", "true");
        fragment.append(empty);
        continue;
      }
      const key = dateKey(year, month, day);
      const items = itemsByDate.get(key) || [];
      const cell = node("button", "day-cell" + (key === selected ? " is-selected" : "") + (key === today ? " is-today" : ""));
      cell.type = "button";
      cell.dataset.date = key;
      cell.setAttribute("aria-pressed", String(key === selected));
      if (key === today) cell.setAttribute("aria-current", "date");
      cell.setAttribute("aria-label", key + (key === today ? " 오늘" : "") + (state ? ", " + items.length + "건" : ", 데이터 조회 불가") + (items.length ? ": " + items.map(item => kindLabel(item) + " " + item.title).join(", ") : ""));
      cell.append(node("span", "day-number", String(day)));
      items.slice(0, 2).forEach(item => cell.append(node("span", "day-preview kind-" + item.kind, kindLabel(item) + " · " + item.title)));
      if (items.length > 2) cell.append(node("span", "more-count", "+" + (items.length - 2) + "건"));
      cell.addEventListener("click", () => {
        selected = key;
        render();
        document.querySelector('[data-date="' + key + '"]').focus({ preventScroll: true });
      });
      fragment.append(cell);
    }
    $("calendar-days").replaceChildren(fragment);
    renderDay(itemsByDate.get(selected) || []);
  }
  function renderDay(items) {
    const [, month, day] = selected.split("-").map(Number);
    $("selected-title").textContent = month + "월 " + day + "일 (" + weekdays[calendarDate(selected).getUTCDay()] + ")";
    $("selected-count").textContent = state ? (filter === "all" ? "일정과 마감 " : "필터에 해당하는 일정 ") + items.length + "건" : "저장 데이터를 읽을 수 없습니다.";
    const fragment = document.createDocumentFragment();
    if (!items.length) {
      const empty = node("div", "empty-day");
      empty.append(node("strong", "", state ? "표시할 일정이 없어요" : "데이터를 확인해 주세요"),
        node("span", "", state ? filter === "all" ? "팀의 다음 일정을 추가해 보세요." : "다른 종류의 일정도 확인해 보세요." : "위의 오류 안내 후 다시 읽기를 눌러 주세요."));
      fragment.append(empty);
    }
    items.forEach(item => {
      const article = node("article", "agenda-item");
      article.dataset.key = item.key;
      article.append(node("span", "agenda-tag kind-" + item.kind, kindLabel(item)), node("h3", "", item.title));
      if (item.kind === "event") {
        article.append(node("p", "agenda-meta", (item.time || "시간 미정") + (item.location ? " · " + item.location : "")));
      } else if (item.kind === "task") {
        article.append(node("p", "agenda-meta", item.assigneeName + " · " + taskStatuses[item.status]));
      }
      if (item.description) article.append(node("p", "agenda-description", item.description));
      if (item.kind === "event" && item.url) {
        const link = node("a", "agenda-link", "관련 링크 ↗");
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        article.append(link);
      }
      const actions = node("div", "agenda-actions");
      if (item.kind === "event") {
        const edit = node("button", "text-button", "수정");
        edit.type = "button";
        edit.setAttribute("aria-label", item.title + " 수정");
        edit.addEventListener("click", () => openForm(item));
        const remove = node("button", "text-button delete", "삭제");
        remove.type = "button";
        remove.setAttribute("aria-label", item.title + " 삭제");
        remove.addEventListener("click", () => {
          deletingId = item.id;
          $("delete-description").textContent = "‘" + item.title + "’ 일정을 삭제합니다.";
          $("delete-message").hidden = true;
          deleteDialog.showModal();
          $("cancel-delete").focus();
        });
        actions.append(edit, remove);
      } else {
        const link = node("a", "agenda-link", item.kind === "task" ? "할 일 관리에서 확인 →" : "대시보드에서 확인 →");
        link.href = item.kind === "task" ? "tasks.html" : "index.html";
        actions.append(link);
      }
      article.append(actions);
      fragment.append(article);
    });
    $("day-items").replaceChildren(fragment);
  }
  function loadView() {
    const result = window.TeamStore ? TeamStore.getState() : { ok: false, error: "저장 기능 파일을 불러오지 못했습니다. 새로고침해 주세요." };
    state = result.ok ? result.data : null;
    $("add-event").disabled = !result.ok;
    $("add-selected").disabled = !result.ok;
    $("retry-load").hidden = result.ok;
    if (!result.ok) notify(result.error, true);
    render();
    // 같은 탭에서도 회의록 연결 영역에 최신 저장 데이터를 전달합니다.
    window.dispatchEvent(new CustomEvent("calendar:state-loaded", { detail: result }));
    return result.ok;
  }
  function openForm(item = null) {
    if (!state) return;
    editingId = item ? item.id : null;
    form.reset();
    $("event-title").setCustomValidity("");
    $("event-url").setCustomValidity("");
    $("form-message").hidden = true;
    $("dialog-title").textContent = item ? "일정 수정" : "새 일정";
    $("save-event").textContent = item ? "변경 저장" : "일정 등록";
    for (const key of ["title", "date", "time", "type", "location", "url", "description"]) {
      form.elements.namedItem(key).value = item ? item[key] || "" : key === "date" ? selected : key === "type" ? "meeting" : "";
    }
    dialog.showModal();
    $("event-title").focus();
  }
  $("prev-month").addEventListener("click", () => { selected = shiftMonth(selected, -1); render(); });
  $("next-month").addEventListener("click", () => { selected = shiftMonth(selected, 1); render(); });
  $("go-today").addEventListener("click", () => { selected = todayInSeoul(); loadView(); });
  document.querySelectorAll("[data-filter]").forEach(button => button.addEventListener("click", () => {
    filter = button.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach(chip => chip.setAttribute("aria-pressed", String(chip === button)));
    render();
  }));
  $("add-event").addEventListener("click", () => openForm());
  $("add-selected").addEventListener("click", () => openForm());
  $("close-dialog").addEventListener("click", () => dialog.close());
  $("cancel-event").addEventListener("click", () => dialog.close());
  $("cancel-delete").addEventListener("click", () => deleteDialog.close());
  // Re-rendering the calendar can remove a dialog's invoking button.
  dialog.addEventListener("close", () => $("add-event").focus({ preventScroll: true }));
  deleteDialog.addEventListener("close", () => $("add-selected").focus({ preventScroll: true }));
  $("event-title").addEventListener("input", () => $("event-title").setCustomValidity(""));
  $("event-url").addEventListener("input", () => $("event-url").setCustomValidity(""));
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (busy || !state) return;
    $("event-title").setCustomValidity($("event-title").value.trim() ? "" : "제목을 입력해 주세요.");
    const url = $("event-url").value.trim();
    $("event-url").setCustomValidity(url && !/^https?:\/\//i.test(url) ? "http 또는 https 주소를 입력해 주세요." : "");
    if (!form.reportValidity()) return;
    const values = new FormData(form);
    const input = Object.fromEntries(["title", "date", "type", "location", "url", "description"].map(key => [key, values.get(key).trim()]));
    input.time = values.get("time") || null;
    busy = true;
    $("save-event").disabled = true;
    try {
      const result = editingId ? TeamStore.updateEvent(editingId, input) : TeamStore.addEvent(input);
      if (!result.ok) {
        $("form-message").textContent = result.error + " 입력한 내용은 유지됩니다.";
        $("form-message").hidden = false;
        return;
      }
      const wasEditing = Boolean(editingId);
      selected = result.data.date;
      // A successful new/edit action should always be visible, even from a different filter.
      filter = "all";
      document.querySelectorAll("[data-filter]").forEach(chip => chip.setAttribute("aria-pressed", String(chip.dataset.filter === "all")));
      dialog.close();
      if (loadView()) notify("‘" + result.data.title + "’ 일정을 " + (wasEditing ? "수정" : "등록") + "했습니다.");
      else notify("저장은 완료했지만 다시 읽지 못했습니다. 다시 등록하지 말고 저장 데이터 다시 읽기를 눌러 주세요.", true);
    } finally {
      busy = false;
      $("save-event").disabled = false;
    }
  });
  $("confirm-delete").addEventListener("click", () => {
    if (busy || !deletingId) return;
    busy = true;
    $("confirm-delete").disabled = true;
    try {
      const result = TeamStore.deleteEvent(deletingId);
      if (!result.ok) {
        $("delete-message").textContent = result.error;
        $("delete-message").hidden = false;
        return;
      }
      deletingId = null;
      deleteDialog.close();
      if (loadView()) notify("일정을 삭제했습니다.");
      else notify("삭제는 완료했지만 다시 읽지 못했습니다. 저장 데이터 다시 읽기를 눌러 주세요.", true);
    } finally {
      busy = false;
      $("confirm-delete").disabled = false;
    }
  });
  $("retry-load").addEventListener("click", () => { if (loadView()) notify("저장 데이터를 다시 읽었습니다."); });
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === window.TeamStore?.STORAGE_KEY) loadView();
  });
  // Returning to an open tab re-reads data and updates the date highlight after midnight.
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadView(); });
  loadView();
})();
