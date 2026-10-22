// 담당: B 장훈기. 모든 변경은 TeamStore를 통해 저장합니다.
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const dates = window.TeamTaskDates;
  const form = $("task-form"), fields = $("task-fields"), titleInput = $("task-title");
  const assignee = $("task-assignee"), submit = $("submit-task"), dialog = $("task-dialog");
  const newTask = $("new-task"), search = $("shell-task-search"), panel = $("search-filter-panel");
  const ownerFilter = $("filter-assignee"), statusFilter = $("filter-status"), priorityFilter = $("filter-priority"), groupsRoot = $("task-list");
  const topBar = document.querySelector(".top-bar");
  const statuses = { todo: "예정", doing: "진행 중", done: "완료" };
  const priorities = { low: "낮음", medium: "보통", high: "높음" };
  let editingId = null, baseline = "", returnFocusId = "new-task", submitting = false;
  let openMenuState = null, suppressFilterOpen = false, midnightTimer, highlightTimer;
  const iconPaths = {
    calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 11h16"/>',
    priority: '<path d="M6 21V3h11l-2 4 2 4H6"/>',
    person: '<circle cx="12" cy="7" r="3"/><path d="M5 21v-3a7 7 0 0 1 14 0v3"/>',
    status: '<path d="m3 6 2 2 3-4m3 2h10M3 13l2 2 3-4m3 2h10M3 20l2 2 3-4m3 2h10"/>'
  };
  function element(tag, className, text = "") {
    const node = document.createElement(tag); node.className = className; node.textContent = text; return node;
  }
  function icon(kind) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    node.setAttribute("viewBox", "0 0 24 24"); node.setAttribute("aria-hidden", "true");
    node.classList.add("property-icon"); node.innerHTML = iconPaths[kind]; // 개발자가 정의한 고정 SVG만 사용
    return node;
  }
  // 이름 초성은 사이드바와 같은 규칙으로 표시합니다.
  function initials(name) {
    return Array.from(name).map(letter => {
      const value = letter.charCodeAt(0) - 0xac00;
      return value >= 0 && value <= 11171 ? "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(value / 588)] : letter.toUpperCase();
    }).slice(0, 3).join("");
  }
  function notify(text, error = false) {
    const target = dialog.open && error ? $("modal-message") : $("page-message");
    target.textContent = text; target.classList.toggle("error", error); target.hidden = false;
  }
  function focusId(id) {
    const target = document.getElementById(id);
    const fallback = !newTask.disabled ? newTask : $("retry-load");
    (target && !target.disabled && target.getClientRects().length ? target : fallback).focus();
  }
  function readInput() {
    const value = key => form.elements.namedItem(key).value;
    return { title: value("title").trim(), description: value("description").trim(), assigneeId: value("assigneeId") || null,
      dueDate: value("dueDate") || null, priority: value("priority") };
  }
  function options(select, members, filter = false) {
    const selected = select.value;
    select.replaceChildren(new Option(filter ? "전체 담당자" : "미지정", ""));
    if (filter) select.add(new Option("미지정", "__unassigned__"));
    members.forEach(member => select.add(new Option(member.name, member.id)));
    if ([...select.options].some(option => option.value === selected)) select.value = selected;
    else if (!filter && selected && dialog.open) {
      select.add(new Option("삭제된 담당자 — 다시 선택해 주세요", selected)); select.value = selected;
    }
  }
  function syncChips() {
    dialog.querySelectorAll('[role="radiogroup"]').forEach(group => {
      group.querySelectorAll('input[type="radio"]').forEach(input => { input.tabIndex = input.checked ? 0 : -1; });
    });
    dialog.querySelectorAll('[data-due-offset]').forEach(chip => {
      chip.setAttribute("aria-pressed", String($("task-due-date").value === dates.addDays(dates.today(), Number(chip.dataset.dueOffset))));
    });
  }
  function assigneeChips(members, selected = form.elements.namedItem("assigneeId")?.value || "") {
    const focusedValue = assignee.contains(document.activeElement) ? document.activeElement.value : null;
    const list = [{ id: "", name: "미지정" }, ...members];
    if (selected && !members.some(member => member.id === selected)) list.push({ id: selected, name: "삭제된 담당자 — 다시 선택해 주세요" });
    assignee.replaceChildren();
    list.forEach(member => {
      const label = element("label", "choice-chip");
      const input = document.createElement("input"); input.type = "radio"; input.className = "chip-radio";
      input.name = "assigneeId"; input.value = member.id; input.defaultChecked = member.id === "";
      input.checked = member.id === selected;
      label.append(input, element("span", "", member.name)); assignee.append(label);
    });
    syncChips();
    if (focusedValue !== null) [...assignee.querySelectorAll("input")].find(input => input.value === focusedValue)?.focus();
  }
  function closeFilters(focusSearch = false) {
    panel.hidden = true; $("search-scrim").hidden = true; search.setAttribute("aria-expanded", "false");
    if (focusSearch && !search.disabled) {
      suppressFilterOpen = true; search.focus(); suppressFilterOpen = false;
    }
  }
  function openFilters() {
    if (search.disabled || dialog.open) return;
    const wasHidden = panel.hidden;
    closeMenu(); panel.hidden = false; $("search-scrim").hidden = false; search.setAttribute("aria-expanded", "true");
    if (wasHidden) panel.scrollTop = 0;
    fitFilterPanel();
  }
  function fitFilterPanel() {
    if (!panel.hidden) panel.style.maxHeight = Math.max(120, window.innerHeight - panel.getBoundingClientRect().top - 16) + "px";
  }
  function closeMenu(restore = false) {
    if (!openMenuState) return;
    const previous = openMenuState;
    openMenuState = null; previous.menu.hidden = true; previous.trigger.setAttribute("aria-expanded", "false");
    if (restore) previous.trigger.focus();
  }
  function openMenu(trigger, menu, last = false) {
    if (openMenuState?.trigger === trigger) { closeMenu(true); return; }
    closeMenu(); closeFilters();
    openMenuState = { trigger, menu };
    menu.hidden = false; trigger.setAttribute("aria-expanded", "true");
    const items = menu.querySelectorAll('[role="menuitem"]');
    items[last ? items.length - 1 : 0].focus();
  }
  function finishModal() {
    dialog.close(); document.body.classList.remove("has-task-dialog"); focusId(returnFocusId);
  }
  function requestClose() {
    if (submitting) return;
    if (JSON.stringify(readInput()) !== baseline &&
        !window.confirm("작성 중인 내용이 있습니다. 닫으면 입력한 내용이 사라집니다. 닫을까요?")) return;
    finishModal();
  }
  function openModal(id = null, openerId = "new-task") {
    const result = TeamStore.getState();
    if (!result.ok) { notify(result.error, true); return; }
    const task = id === null ? null : result.data.tasks.find(row => row.id === id);
    if (id !== null && !task) { loadView(); notify("수정할 할 일을 찾을 수 없습니다.", true); return; }
    closeMenu(); closeFilters(); returnFocusId = openerId; editingId = id;
    form.reset(); assigneeChips(result.data.members, "");
    titleInput.setCustomValidity("");
    if (task) {
      for (const key of ["title", "description", "assigneeId", "dueDate", "priority"]) form.elements.namedItem(key).value = task[key] ?? "";
    }
    $("form-heading").textContent = task ? "할 일 수정" : "새 할 일";
    $("form-hint").textContent = task ? "내용을 변경한 뒤 수정 저장을 누르세요. 진행 상태는 목록에서 변경할 수 있어요." :
      "제목은 필수입니다. 나머지는 나중에 정해도 괜찮아요.";
    submit.textContent = task ? "수정 저장" : "할 일 등록";
    renderConnections(task, result.data);
    syncChips();
    $("modal-message").hidden = true; fields.disabled = false;
    baseline = JSON.stringify(readInput());
    dialog.showModal(); document.body.classList.add("has-task-dialog"); titleInput.focus();
  }
  function matchesFilters(task) {
    const owner = ownerFilter.value;
    return (!owner || (owner === "__unassigned__" ? task.assigneeId === null : task.assigneeId === owner)) &&
      (!statusFilter.value || task.status === statusFilter.value) &&
      (!priorityFilter.value || task.priority === priorityFilter.value) &&
      task.title.toLocaleLowerCase("ko").includes(search.value.trim().toLocaleLowerCase("ko"));
  }
  function jumpToTask(id) {
    // 패널과 본문은 같은 필터 결과를 사용하므로 대상 행도 본문에 표시됩니다.
    const row = [...groupsRoot.querySelectorAll(".task-item")].find(item => item.dataset.taskId === id);
    closeFilters();
    if (!row) { search.focus(); return; }
    clearTimeout(highlightTimer);
    groupsRoot.querySelectorAll(".is-search-target").forEach(item => item.classList.remove("is-search-target"));
    row.classList.add("is-search-target");
    row.tabIndex = -1; row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    highlightTimer = setTimeout(() => row.classList.remove("is-search-target"), 2500);
  }
  function renderSearchResults(tasks, members, reference) {
    const root = $("search-results"), previous = document.activeElement?.dataset.searchTaskId;
    $("search-results-section").hidden = !search.value.trim();
    root.replaceChildren();
    $("search-no-results").hidden = tasks.length > 0;
    $("search-results-count").textContent = "일치하는 할 일 " + tasks.length + "개";
    if (!search.value.trim()) return;
    tasks.forEach(task => {
      const item = element("li", "search-result");
      const button = element("button", "search-result-button"); button.type = "button";
      button.dataset.searchTaskId = task.id;
      const check = element("span", "result-check" + (task.status === "done" ? " is-complete" : ""), task.status === "done" ? "✓" : "");
      check.setAttribute("aria-hidden", "true");
      const text = element("span", "result-text");
      text.append(element("span", "result-title", task.title),
        element("span", "result-detail", (members.get(task.assigneeId)?.name || "미지정") + " · " + (task.dueDate ? dates.label(task.dueDate, reference) : "마감일 없음")));
      const name = task.title + " · " + (members.get(task.assigneeId)?.name || "미지정") + " · " + (task.dueDate || "마감일 없음") +
        (task.status === "done" ? " · 완료" : "") + " · 목록으로 이동";
      button.setAttribute("aria-label", name);
      button.append(check, text); button.addEventListener("click", () => jumpToTask(task.id));
      item.append(button); root.append(item);
    });
    if (previous) {
      const next = [...root.querySelectorAll("button")].find(button => button.dataset.searchTaskId === previous);
      if (next) next.focus({ preventScroll: true });
      else { suppressFilterOpen = true; search.focus({ preventScroll: true }); suppressFilterOpen = false; }
    }
  }
  function changeStatus(task, status, control) {
    const focusedId = control.id;
    control.disabled = true;
    const result = TeamStore.updateTask(task.id, { status });
    if (!result.ok) {
      control.disabled = false;
      if (control.matches("select")) control.value = task.status;
      if (["NOT_FOUND", "INVALID_DATA", "UNSUPPORTED_VERSION", "READ_FAILED"].includes(result.code)) loadView();
      notify(result.error + " 상태를 변경하지 못했습니다.", true); return;
    }
    if (loadView()) {
      notify("‘" + result.data.title + "’ 상태를 ‘" + statuses[result.data.status] + "’(으)로 변경했습니다.");
      focusId(focusedId);
    } else notify("상태는 저장했지만 목록을 다시 읽지 못했습니다. 저장 데이터 다시 읽기를 눌러 주세요.", true);
  }
  function deleteTask(task) {
    closeMenu(true);
    if (!window.confirm("‘" + task.title + "’ 할 일을 삭제할까요? 삭제하면 되돌릴 수 없습니다.")) return;
    const result = TeamStore.deleteTask(task.id);
    if (!result.ok) {
      if (["NOT_FOUND", "INVALID_DATA", "UNSUPPORTED_VERSION", "READ_FAILED"].includes(result.code)) loadView();
      notify(result.error + " 삭제하지 못했습니다.", true); return;
    }
    if (loadView()) {
      notify("‘" + task.title + "’ 할 일을 삭제했습니다.");
      (groupsRoot.querySelector(".task-check") || newTask).focus();
    } else notify("삭제는 저장했지만 목록을 다시 읽지 못했습니다. 저장 데이터 다시 읽기를 눌러 주세요.", true);
  }
  function renderConnections(task, state) {
    const root = $("task-connections"); root.replaceChildren(); root.hidden = !task;
    if (!task) return;
    root.append(element("h3", "", "연결된 회의록과 자료"));
    const addLink = (text, href, external = false) => {
      const a = element("a", "task-connection-link", text); a.href = href;
      if (external) { a.target = "_blank"; a.rel = "noopener noreferrer"; } root.append(a);
    };
    const minute = state.minutes.find(row => row.id === task.sourceMinuteId);
    if (minute) addLink("출처 회의록 · " + minute.title, "minutes.html?id=" + encodeURIComponent(minute.id));
    state.resources.filter(row => row.taskId === task.id).forEach(resource => addLink(resource.title + " ↗", resource.url, true));
    addLink("＋ 이 할 일에 자료 연결", "resources.html?action=new&taskId=" + encodeURIComponent(task.id));
  }
  function taskRow(task, members, reference, state) {
    const row = element("div", "task-item task-grid" + (task.status === "done" ? " is-complete" : ""));
    row.setAttribute("role", "row"); row.dataset.taskId = task.id;
    const nameCell = element("div", "task-name-cell"); nameCell.setAttribute("role", "cell");
    const check = element("button", "task-check"); check.type = "button"; check.id = "check-" + task.id;
    check.setAttribute("aria-pressed", String(task.status === "done"));
    check.setAttribute("aria-label", task.title + (task.status === "done" ? " 예정으로 변경" : " 완료로 변경"));
    const tick = element("span", "", "✓"); tick.setAttribute("aria-hidden", "true"); check.append(tick);
    check.addEventListener("click", () => changeStatus(task, task.status === "done" ? "todo" : "done", check));
    const title = element("span", "task-title", task.title); title.title = task.title;
    const copy = element("div", "task-name-content"); copy.append(title);
    const connections = element("div", "task-row-connections");
    if (task.sourceMinuteId) {
      const source = element("a", "", "회의록"); source.href = "minutes.html?id=" + encodeURIComponent(task.sourceMinuteId); connections.append(source);
    }
    const resourceCount = state.resources.filter(row => row.taskId === task.id).length;
    if (resourceCount) {
      const resources = element("a", "", "자료 " + resourceCount); resources.href = "resources.html?taskId=" + encodeURIComponent(task.id); connections.append(resources);
    }
    if (connections.childElementCount) copy.append(connections);
    nameCell.append(check, copy);
    if (task.description) nameCell.append(element("span", "sr-only", "상세 내용: " + task.description));
    const dueCell = element("div", "task-due-cell"); dueCell.setAttribute("role", "cell");
    dueCell.dataset.column = "마감일";
    const due = element(task.dueDate ? "time" : "span", "task-due", dates.label(task.dueDate, reference));
    if (task.dueDate) { due.dateTime = task.dueDate; due.title = task.dueDate; }
    if ([reference, dates.addDays(reference, 1)].includes(task.dueDate)) due.classList.add("is-near");
    dueCell.append(due);
    const statusCell = element("div", "task-status-cell"); statusCell.setAttribute("role", "cell"); statusCell.dataset.column = "상태";
    const status = element("select", "task-status-select status-pill status-" + task.status);
    status.id = "task-status-" + task.id; status.setAttribute("aria-label", task.title + " 상태 변경");
    Object.entries(statuses).forEach(([value, label]) => status.add(new Option(label, value)));
    status.value = task.status;
    status.addEventListener("change", () => { if (status.value !== task.status) changeStatus(task, status.value, status); });
    statusCell.append(status);
    const priorityCell = element("div", "task-priority-cell"); priorityCell.setAttribute("role", "cell"); priorityCell.dataset.column = "우선순위";
    priorityCell.append(element("span", "badge priority-" + task.priority, priorities[task.priority]));
    const memberCell = element("div", "task-member-cell"); memberCell.setAttribute("role", "cell"); memberCell.dataset.column = "담당자";
    const member = members.get(task.assigneeId);
    const avatar = element("span", "initial-avatar task-avatar", member ? initials(member.name) : "—");
    avatar.title = member?.name || "미지정"; avatar.setAttribute("role", "img"); avatar.setAttribute("aria-label", avatar.title);
    memberCell.append(avatar);
    const actions = element("div", "task-actions"); actions.setAttribute("role", "cell");
    const trigger = element("button", "icon-button task-menu-trigger", "⋮");
    trigger.type = "button"; trigger.id = "task-menu-" + task.id;
    trigger.setAttribute("aria-label", task.title + " 메뉴"); trigger.setAttribute("aria-haspopup", "menu");
    trigger.setAttribute("aria-expanded", "false"); trigger.setAttribute("aria-controls", "menu-" + task.id);
    const menu = element("div", "task-menu"); menu.id = "menu-" + task.id;
    menu.setAttribute("role", "menu"); menu.setAttribute("aria-label", task.title + " 작업"); menu.hidden = true;
    const edit = element("button", "edit-task", "수정"); edit.type = "button"; edit.setAttribute("role", "menuitem"); edit.tabIndex = -1;
    edit.addEventListener("click", () => openModal(task.id, trigger.id));
    const remove = element("button", "delete-task", "삭제"); remove.type = "button"; remove.setAttribute("role", "menuitem"); remove.tabIndex = -1;
    remove.addEventListener("click", () => deleteTask(task));
    menu.append(edit, remove); actions.append(trigger, menu);
    trigger.addEventListener("click", () => openMenu(trigger, menu));
    trigger.addEventListener("keydown", event => {
      if (["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); openMenu(trigger, menu, event.key === "ArrowUp"); }
    });
    menu.addEventListener("keydown", event => {
      const items = [...menu.querySelectorAll('[role="menuitem"]')];
      const index = items.indexOf(document.activeElement);
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeMenu(true); }
      else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 :
          (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[next].focus();
      } else if (event.key === "Tab") {
        event.preventDefault(); closeMenu();
        const all = [...document.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),select:not(:disabled)')]
          .filter(el => el.getClientRects().length && !el.closest("[hidden]") && !el.closest("dialog"));
        const at = all.indexOf(trigger); (all[at + (event.shiftKey ? -1 : 1)] || newTask).focus();
      }
    });
    row.append(nameCell, dueCell, statusCell, priorityCell, memberCell, actions);
    return row;
  }
  function render(state) {
    closeMenu();
    options(ownerFilter, state.members, true);
    if (dialog.open) assigneeChips(state.members);
    const reference = dates.today();
    const members = new Map(state.members.map(member => [member.id, member]));
    const visible = state.tasks.filter(matchesFilters).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    const fragment = document.createDocumentFragment();
    for (const [key, label] of dates.groups) {
      const tasks = visible.filter(task => dates.groupFor(task.dueDate, reference) === key);
      if (!tasks.length) continue;
      const card = element("section", "card task-group"); card.dataset.group = key;
      card.setAttribute("aria-labelledby", "group-" + key);
      const table = element("div", "task-table"); table.setAttribute("role", "table"); table.setAttribute("aria-label", label + " 할 일");
      const head = element("div", "group-heading task-grid"); head.setAttribute("role", "row");
      const nameHead = element("div", "group-title"); nameHead.setAttribute("role", "columnheader");
      const heading = element("h2", "", label); heading.id = "group-" + key; nameHead.append(heading);
      head.append(nameHead);
      for (const text of ["마감일", "상태", "우선순위", "담당자", "작업"]) {
        const cell = element("span", "column-heading" + (text === "작업" ? " sr-only" : ""), text);
        cell.setAttribute("role", "columnheader"); head.append(cell);
      }
      const body = element("div", "task-rows"); body.setAttribute("role", "rowgroup");
      tasks.forEach(task => body.append(taskRow(task, members, reference, state)));
      table.append(head, body); card.append(table); fragment.append(card);
    }
    groupsRoot.replaceChildren(fragment);
    renderSearchResults(visible, members, reference);
    $("empty-state").hidden = state.tasks.length > 0;
    $("no-filter-results").hidden = !state.tasks.length || visible.length > 0;
    const filtered = ownerFilter.value || statusFilter.value || priorityFilter.value || search.value.trim();
    $("task-count").textContent = filtered ? visible.length + " / 전체 " + state.tasks.length + "개" : visible.length + "개";
    const countText = "전체 " + state.tasks.length + "개 중 " + visible.length + "개 표시";
    $("filter-summary").textContent = ownerFilter.selectedOptions[0].textContent + " · " +
      statusFilter.selectedOptions[0].textContent + " · " + priorityFilter.selectedOptions[0].textContent +
      (search.value.trim() ? " · 제목: " + search.value.trim() : "") + " — " + countText;
    $("panel-count").textContent = countText;
    $("filter-summary").hidden = false;
  }
  function loadView() {
    const result = window.TeamStore?.getState();
    const ok = !!result?.ok;
    newTask.disabled = !ok; search.disabled = !ok; $("filter-fields").disabled = !ok;
    if (dialog.open) fields.disabled = !ok;
    $("retry-load").hidden = ok;
    if (!ok) {
      closeMenu(); closeFilters(); groupsRoot.replaceChildren(); $("search-results").replaceChildren(); $("search-results-section").hidden = true;
      $("empty-state").hidden = true; $("no-filter-results").hidden = true; $("filter-summary").hidden = true;
      $("task-count").textContent = "조회 불가";
      notify(result?.error || "저장 기능 파일을 불러오지 못했습니다. 페이지를 새로고침해 주세요.", true);
      return false;
    }
    render(result.data); return true;
  }
  newTask.addEventListener("click", () => openModal());
  $("close-task-dialog").addEventListener("click", requestClose);
  dialog.addEventListener("cancel", event => { event.preventDefault(); requestClose(); });
  dialog.addEventListener("click", event => {
    const rect = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) requestClose();
  });
  dialog.addEventListener("keydown", event => {
    if (event.key !== "Tab") return;
    const controls = [...dialog.querySelectorAll('button,input,select,textarea,[tabindex="0"]')]
      .filter(el => !el.matches(":disabled") && el.tabIndex !== -1 && el.getClientRects().length);
    const first = controls[0], last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  titleInput.addEventListener("input", () => titleInput.setCustomValidity(""));
  form.addEventListener("change", syncChips);
  dialog.querySelectorAll('[data-due-offset]').forEach(chip => chip.addEventListener("click", () => {
    $("task-due-date").value = dates.addDays(dates.today(), Number(chip.dataset.dueOffset)); syncChips();
  }));
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (submitting || fields.disabled) return;
    titleInput.setCustomValidity(titleInput.value.trim() ? "" : "할 일 제목을 입력해 주세요.");
    if (!form.reportValidity()) return;
    const wasEditing = editingId !== null, input = readInput();
    submitting = true; submit.disabled = true; submit.textContent = "저장 중…";
    try {
      const result = wasEditing ? TeamStore.updateTask(editingId, input) : TeamStore.addTask(input);
      if (!result.ok) { notify(result.error + " 입력한 내용은 그대로 남아 있습니다.", true); $("modal-message").focus(); return; }
      finishModal();
      if (loadView()) {
        const hidden = matchesFilters(result.data) ? "" : " 현재 필터 조건에 맞지 않아 목록에는 표시되지 않습니다.";
        notify("‘" + result.data.title + "’ 할 일을 " + (wasEditing ? "수정했습니다." : "등록했습니다.") + hidden);
        focusId(returnFocusId);
      } else notify("저장은 완료했지만 목록을 다시 읽지 못했습니다. 저장 데이터 다시 읽기를 눌러 주세요.", true);
    } finally {
      submitting = false; submit.disabled = false; submit.textContent = wasEditing ? "수정 저장" : "할 일 등록";
    }
  });
  search.addEventListener("focus", () => { if (!suppressFilterOpen) openFilters(); });
  search.addEventListener("click", openFilters);
  search.addEventListener("input", () => { openFilters(); loadView(); });
  ownerFilter.addEventListener("change", loadView); statusFilter.addEventListener("change", loadView); priorityFilter.addEventListener("change", loadView);
  $("reset-filters").addEventListener("click", () => {
    search.value = ""; ownerFilter.value = ""; statusFilter.value = ""; priorityFilter.value = ""; loadView();
  });
  $("close-filters").addEventListener("click", () => closeFilters(true));
  topBar.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) { event.preventDefault(); closeFilters(true); }
    if (event.isComposing || event.keyCode === 229) return;
    const results = [...$("search-results").querySelectorAll("button")];
    const index = results.indexOf(document.activeElement), fromSearch = event.target === search;
    if (!search.value.trim() || (!fromSearch && index < 0)) return;
    if (["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault(); openFilters();
      if (!results.length) return;
      const next = index < 0 ? (event.key === "ArrowDown" ? 0 : results.length - 1) :
        (index + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      results[next].focus();
    } else if (event.key === "Enter" && fromSearch && !panel.hidden && results.length) {
      event.preventDefault(); jumpToTask(results[0].dataset.searchTaskId);
    }
  });
  $("search-scrim").addEventListener("pointerdown", () => { closeFilters(); search.blur(); });
  window.addEventListener("resize", fitFilterPanel);
  document.addEventListener("pointerdown", event => {
    if (openMenuState && !openMenuState.trigger.parentElement.contains(event.target)) closeMenu();
  });
  document.addEventListener("focusin", event => {
    if (openMenuState && !openMenuState.trigger.parentElement.contains(event.target)) closeMenu();
    if (!panel.hidden && !topBar.contains(event.target)) closeFilters();
  });
  $("retry-load").addEventListener("click", () => { if (loadView()) notify("저장 데이터를 다시 읽었습니다."); });
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === window.TeamStore?.STORAGE_KEY) loadView();
  });
  function scheduleMidnight() {
    clearTimeout(midnightTimer);
    const next = dates.dayNumber(dates.addDays(dates.today(), 1)) - 9 * 3600000;
    midnightTimer = setTimeout(() => { loadView(); scheduleMidnight(); }, Math.max(100, next - Date.now() + 50));
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { loadView(); scheduleMidnight(); } });
  // 속성 아이콘은 개발자가 정의한 고정 SVG로 표시합니다.
  const labels = dialog.querySelectorAll(".property-label > span");
  ["calendar", "priority", "person"].forEach((kind, i) => labels[i].replaceWith(icon(kind)));
  panel.querySelectorAll("[data-filter-icon]").forEach(placeholder => placeholder.replaceWith(icon(placeholder.dataset.filterIcon)));
  const ready = loadView(); scheduleMidnight();
  const query = new URLSearchParams(location.search);
  if (ready && query.has("q")) { search.value = query.get("q"); loadView(); }
  if (ready && (query.get("action") === "new" || location.hash === "#task-title")) openModal();
  else if (ready && query.get("id")) {
    const task = TeamStore.getTasks().data?.find(row => row.id === query.get("id"));
    if (task) { jumpToTask(task.id); openModal(task.id); }
    else notify("연결된 할 일을 찾을 수 없습니다. 삭제되었는지 확인해 주세요.", true);
  }
})();
