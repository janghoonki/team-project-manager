// 담당: D · 임유정. 회의록 CRUD와 일정·후속 할 일·자료 연결.
(function () {
  "use strict";
  const ui = window.RecordsUI, { $, el, icon, button, link, options, notify } = ui;
  const form = $("minute-dialog-form"), taskForm = $("followup-dialog-form");
  let state = null, editingId = null, detailId = null, taskMinuteId = null, submitting = false, authorFilter = "";
  const editor = ui.modal("minute-dialog", readInput), detail = ui.modal("minute-detail"), taskEditor = ui.modal("followup-dialog", readTask);
  const statuses = { todo: "예정", doing: "진행 중", done: "완료" };
  function readInput() {
    return { title: $("minute-title").value.trim(), date: $("minute-date").value,
      eventId: $("minute-event").value || null, authorId: $("minute-author").value || null,
      attendeeIds: [...$("minute-attendees").querySelectorAll("input:checked")].map(node => node.value),
      discussion: $("minute-discussion").value.trim(), decisions: $("minute-decisions").value.trim(), followUpNotes: $("minute-followup").value.trim() };
  }
  function readTask() {
    return { title: $("followup-title").value.trim(), description: $("followup-description").value.trim(),
      assigneeId: $("followup-assignee").value || null, dueDate: $("followup-date").value || null,
      priority: $("followup-priority").value, sourceMinuteId: taskMinuteId };
  }
  function fresh() {
    const result = window.TeamStore?.getState();
    if (!result?.ok) { notify(result?.error || "저장 기능을 불러오지 못했습니다.", true); return false; }
    state = result.data; return true;
  }
  function openEditor(id = null, eventId = null) {
    if (!fresh()) return;
    const minute = id ? state.minutes.find(row => row.id === id) : null;
    if (id && !minute) { notify("회의록을 찾을 수 없습니다. 목록을 다시 확인해 주세요.", true); loadView(); return; }
    detail.finish(false); editingId = id; form.reset();
    options($("minute-author"), state.members);
    options($("minute-event"), state.events.filter(row => row.type === "meeting" || row.id === minute?.eventId), "일정 연결 안 함", row => ui.date(row.date) + " · " + row.title);
    $("minute-attendees").replaceChildren();
    state.members.forEach(member => {
      const label = el("label", "record-attendee"), input = el("input"); input.type = "checkbox"; input.name = "attendeeIds"; input.value = member.id;
      input.checked = minute?.attendeeIds.includes(member.id) || false;
      label.append(input, document.createTextNode(member.name)); $("minute-attendees").append(label);
    });
    if (!state.members.length) $("minute-attendees").append(el("p", "record-form-hint", "등록된 팀원이 없습니다. 참석자는 나중에 추가할 수 있습니다."));
    $("minute-date").value = minute?.date || ui.today();
    const fields = { title: "title", author: "authorId", event: "eventId", discussion: "discussion", decisions: "decisions", followup: "followUpNotes" };
    for (const [key, field] of Object.entries(fields)) $("minute-" + key).value = minute?.[field] || "";
    if (!minute && eventId) {
      const event = state.events.find(row => row.id === eventId && row.type === "meeting");
      if (event) { $("minute-event").value = event.id; $("minute-title").value = event.title; $("minute-date").value = event.date; }
      else notify("연결할 회의 일정을 찾을 수 없습니다. 회의 정보를 직접 입력해 주세요.", true);
    }
    $("minute-dialog-heading").textContent = minute ? "회의록 수정" : "새 회의록";
    $("minute-dialog-submit").textContent = minute ? "수정 저장" : "회의록 저장";
    editor.open($("minute-title"));
  }
  function openTask(id) {
    if (!fresh()) return;
    const minute = state.minutes.find(row => row.id === id);
    if (!minute) { notify("원본 회의록을 찾을 수 없습니다.", true); return; }
    detail.finish(false); taskMinuteId = id; taskForm.reset(); options($("followup-assignee"), state.members);
    $("followup-title").value = (minute.followUpNotes.split("\n").find(line => line.trim()) || "").slice(0, 100);
    $("followup-description").value = minute.followUpNotes.slice(0, 2000);
    $("followup-source").textContent = "출처: " + minute.title;
    taskEditor.open($("followup-title"));
  }
  function taskSection(minute) {
    const section = el("section", "record-section"), bar = el("div", "record-section-bar");
    const tasks = state.tasks.filter(row => row.sourceMinuteId === minute.id);
    bar.append(el("h3", "", "연결된 후속 업무 " + tasks.length), button("＋ 할 일로 등록", "record-secondary", () => openTask(minute.id))); section.append(bar);
    if (!tasks.length) section.append(el("p", "record-section-empty", "후속 업무를 할 일로 등록하고 진행 상황을 확인하세요."));
    const list = el("ul", "record-related-list");
    tasks.forEach(task => {
      const item = el("li"); item.append(link(task.title, "tasks.html?id=" + encodeURIComponent(task.id)));
      const meta = el("div", "record-related-meta");
      meta.append(el("span", "record-tag" + (task.status === "done" ? " record-success" : ""), statuses[task.status]), el("span", "", ui.memberName(state, task.assigneeId)), el("span", "", "마감 " + ui.date(task.dueDate)));
      item.append(meta); list.append(item);
    });
    section.append(list); return section;
  }
  function resourceSection(minute) {
    const section = el("section", "record-section"), bar = el("div", "record-section-bar");
    const resources = state.resources.filter(row => row.minuteId === minute.id);
    bar.append(el("h3", "", "관련 자료 " + resources.length), link("＋ 자료 등록", "resources.html?action=new&minuteId=" + encodeURIComponent(minute.id), "record-secondary")); section.append(bar);
    const list = el("ul", "record-related-list");
    resources.forEach(resource => {
      const item = el("li"); item.append(link(resource.title + " ↗", resource.url, "record-link", true));
      const meta = el("div", "record-related-meta"); meta.append(link("자료 정보 보기", "resources.html?id=" + encodeURIComponent(resource.id)), el("span", "", ui.memberName(state, resource.authorId))); item.append(meta); list.append(item);
    });
    if (!resources.length) section.append(el("p", "record-section-empty", "회의에서 참고한 문서나 발표 자료를 연결해 보세요."));
    section.append(list); return section;
  }
  function renderDetail(id) {
    const minute = state.minutes.find(row => row.id === id);
    if (!minute) { detail.finish(); notify("회의록이 삭제되었거나 더 이상 존재하지 않습니다.", true); return false; }
    const body = $("minute-detail-body"); body.replaceChildren(el("h3", "record-detail-title", minute.title));
    const meta = el("p", "record-meta"); meta.append(el("span", "", "회의일 " + ui.date(minute.date)), el("span", "", "작성자 " + ui.memberName(state, minute.authorId)), el("span", "", "등록 " + ui.stamp(minute.createdAt)));
    body.append(meta, ui.messageSection("참석자", minute.attendeeIds.map(id => ui.memberName(state, id)).join(", ") || "선택한 참석자가 없습니다."));
    const event = state.events.find(row => row.id === minute.eventId);
    if (event) {
      const section = ui.messageSection("연결된 회의 일정", event.title + " · " + ui.date(event.date) + (event.time ? " " + event.time : ""));
      section.append(link("일정에서 확인", "calendar.html?eventId=" + encodeURIComponent(event.id))); body.append(section);
    }
    body.append(ui.messageSection("논의 내용", minute.discussion));
    const decisions = ui.messageSection("결정 사항", minute.decisions); decisions.classList.add("record-decision"); body.append(decisions);
    body.append(ui.messageSection("후속 업무 메모", minute.followUpNotes), taskSection(minute), resourceSection(minute));
    $("minute-detail-actions").replaceChildren(button("삭제", "record-danger", () => deleteMinute(id)), button("닫기", "record-secondary", () => detail.finish()), button("회의록 수정", "record-primary", () => openEditor(id)));
    return true;
  }
  function openDetail(id) { if (fresh() && renderDetail(id)) { detailId = id; detail.open(); } }
  function deleteMinute(id) {
    if (!window.confirm("이 회의록을 삭제할까요? 후속 할 일과 자료는 유지되고 회의록 연결만 해제됩니다.")) return;
    const result = TeamStore.deleteMinute(id);
    if (!result.ok) {
      const message = el("p", "record-message is-error"); message.tabIndex = -1; message.setAttribute("role", "alert");
      $("minute-detail-body").append(message); notify(result.error, true, message); return;
    }
    detail.finish(); detailId = null;
    if (loadView()) notify("회의록을 삭제했습니다. 연결된 할 일과 자료는 유지됩니다.");
  }
  function renderList() {
    const query = $("records-search").value.trim().toLocaleLowerCase("ko"), author = $("records-author").value;
    const from = $("minutes-from").value, to = $("minutes-to").value, sort = $("records-sort").value;
    const visible = state.minutes.filter(minute => (!query || [minute.title, minute.discussion, minute.decisions, minute.followUpNotes].some(value => value.toLocaleLowerCase("ko").includes(query))) &&
      (!author || (author === "__unassigned__" ? minute.authorId === null : minute.authorId === author)) && (!from || minute.date >= from) && (!to || minute.date <= to));
    visible.sort((a, b) => (sort === "updated" ? b.updatedAt.localeCompare(a.updatedAt) : sort === "date-asc" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)) || b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    $("minutes-list").replaceChildren();
    visible.forEach(minute => {
      const row = button("", "minute-row", () => openDetail(minute.id)); row.dataset.minuteId = minute.id;
      const symbol = el("span", "minute-symbol"); symbol.append(icon("note"));
      const copy = el("span", "minute-copy"); copy.append(el("span", "minute-title", minute.title), el("span", "minute-excerpt", minute.discussion));
      const tags = el("span", "record-tags"), tasks = state.tasks.filter(row => row.sourceMinuteId === minute.id);
      if (minute.eventId) tags.append(el("span", "record-tag", "일정 연결"));
      if (minute.decisions) tags.append(el("span", "record-tag", "결정 사항"));
      if (tasks.length) tags.append(el("span", "record-tag minute-related-count", "후속 업무 " + tasks.filter(row => row.status === "done").length + "/" + tasks.length));
      const byline = el("span", "minute-byline"); byline.append(el("span", "", ui.date(minute.date)), el("span", "", "작성 " + ui.memberName(state, minute.authorId)), el("span", "", "참석 " + minute.attendeeIds.length + "명"));
      copy.append(tags, byline); const arrow = el("span", "minute-arrow", "›"); arrow.setAttribute("aria-hidden", "true");
      row.append(symbol, copy, arrow); $("minutes-list").append(row);
    });
    $("records-count").textContent = visible.length + " / 전체 " + state.minutes.length + "개";
    $("records-empty").hidden = state.minutes.length !== 0; $("records-no-results").hidden = !state.minutes.length || visible.length > 0;
    $("minutes-total").textContent = state.minutes.length; $("minutes-month").textContent = state.minutes.filter(row => row.date.startsWith(ui.today().slice(0, 7))).length;
    const linked = state.tasks.filter(row => row.sourceMinuteId); $("minutes-tasks").textContent = linked.filter(row => row.status === "done").length + " / " + linked.length;
  }
  function loadView() {
    const ok = fresh(); $("new-record").disabled = !ok; $("records-retry").hidden = ok;
    for (const id of ["records-search", "records-author", "records-sort", "minutes-from", "minutes-to", "records-reset"]) $(id).disabled = !ok;
    if (!ok) {
      state = null; $("minutes-list").replaceChildren(); $("records-empty").hidden = true; $("records-no-results").hidden = true; $("records-count").textContent = "조회 불가";
      ["minutes-total", "minutes-month", "minutes-tasks"].forEach(id => { $(id).textContent = "—"; }); return false;
    }
    options($("records-author"), state.members, "전체 작성자"); $("records-author").add(new Option("미지정", "__unassigned__"));
    if (authorFilter === "__unassigned__") $("records-author").value = authorFilter;
    renderList(); if (detail.dialog.open && detailId) renderDetail(detailId); return true;
  }
  function reset() { $("records-search").value = ""; $("records-author").value = ""; authorFilter = ""; $("minutes-from").value = ""; $("minutes-to").value = ""; $("records-sort").value = "date-desc"; if (state) renderList(); }
  $("minute-event").addEventListener("change", () => {
    const result = TeamStore.getState();
    if (!result.ok) { notify(result.error, true, $("minute-dialog-error")); return; }
    const event = result.data.events.find(row => row.id === $("minute-event").value);
    if (event) { $("minute-title").value = event.title; $("minute-date").value = event.date; }
  });
  form.addEventListener("submit", event => {
    event.preventDefault(); if (submitting || !ui.validate(form)) return;
    submitting = true; $("minute-dialog-submit").disabled = true;
    try {
      const result = editingId ? TeamStore.updateMinute(editingId, readInput()) : TeamStore.addMinute(readInput());
      if (!result.ok) { notify(result.error + " 입력한 내용은 유지됩니다.", true, $("minute-dialog-error")); return; }
      editor.finish(); if (loadView()) { reset(); notify(editingId ? "회의록을 수정했습니다." : "회의록을 저장했습니다."); openDetail(result.data.id); }
    } finally { submitting = false; $("minute-dialog-submit").disabled = false; }
  });
  taskForm.addEventListener("submit", event => {
    event.preventDefault(); if (submitting || !ui.validate(taskForm)) return;
    submitting = true; $("followup-dialog-submit").disabled = true;
    try {
      const result = TeamStore.addTask(readTask());
      if (!result.ok) { notify(result.error + " 입력한 내용은 유지됩니다.", true, $("followup-dialog-error")); return; }
      taskEditor.finish(); if (loadView()) { notify("후속 업무를 할 일 관리에 등록했습니다."); openDetail(taskMinuteId); }
    } finally { submitting = false; $("followup-dialog-submit").disabled = false; }
  });
  ["new-record", "empty-new"].forEach(id => $(id).addEventListener("click", () => openEditor()));
  ["records-reset", "empty-reset"].forEach(id => $(id).addEventListener("click", reset));
  $("records-search").addEventListener("input", () => { if (state) renderList(); });
  ["records-author", "records-sort", "minutes-from", "minutes-to"].forEach(id => $(id).addEventListener("change", () => { authorFilter = $("records-author").value; if (state) renderList(); }));
  $("records-retry").addEventListener("click", () => { if (loadView()) notify("저장 데이터를 다시 읽었습니다."); });
  document.querySelectorAll("[data-record-icon]").forEach(node => node.replaceWith(icon(node.dataset.recordIcon)));
  ui.watch(loadView);
  if (loadView()) {
    const query = new URLSearchParams(location.search);
    if (query.get("id")) openDetail(query.get("id"));
    else if (query.get("eventId")) { const minute = state.minutes.find(row => row.eventId === query.get("eventId")); if (minute) openDetail(minute.id); else openEditor(null, query.get("eventId")); }
    else if (query.get("action") === "new") openEditor();
  }
})();
