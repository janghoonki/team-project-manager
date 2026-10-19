// 담당: B 장훈기. 저장은 TeamStore 함수로만 처리합니다.
(function () {
  "use strict";
  const form = document.getElementById("task-form");
  const fields = document.getElementById("task-fields");
  const titleInput = document.getElementById("task-title");
  const assignee = document.getElementById("task-assignee");
  const button = document.getElementById("submit-task");
  const message = document.getElementById("page-message");
  const retry = document.getElementById("retry-load");
  const list = document.getElementById("task-list");
  let submitting = false;
  let editingId = null;
  let baseline = "";
  const cancel = document.getElementById("cancel-edit");
  const heading = document.getElementById("form-heading");
  const hint = document.getElementById("form-hint");
  const filterFields = document.getElementById("filter-fields");
  const ownerFilter = document.getElementById("filter-assignee");
  const statusFilter = document.getElementById("filter-status");
  const resetFilters = document.getElementById("reset-filters");
  const summary = document.getElementById("filter-summary");
  const statuses = { todo: "예정", doing: "진행 중", done: "완료" };
  const priorities = { low: "낮음", medium: "보통", high: "높음" };

  function notify(text, error = false) {
    message.textContent = text;
    message.classList.toggle("error", error);
    message.hidden = false;
  }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }
  function readInput() {
    const value = name => form.elements.namedItem(name).value;
    return {
      title: value("title").trim(),
      description: value("description").trim(),
      assigneeId: value("assigneeId") || null,
      dueDate: value("dueDate") || null,
      priority: value("priority")
    };
  }
  function resetEditor() {
    editingId = null;
    form.reset();
    titleInput.setCustomValidity("");
    heading.textContent = "새 할 일";
    hint.textContent = "제목은 필수입니다. 나머지는 나중에 정해도 괜찮아요.";
    button.textContent = "할 일 등록";
    cancel.hidden = true;
    baseline = JSON.stringify(readInput());
  }
  function startEditing(id) {
    if (editingId === id) { titleInput.focus(); return; }
    if (JSON.stringify(readInput()) !== baseline &&
        !window.confirm("작성 중인 내용이 있습니다. 버리고 선택한 할 일을 수정할까요?")) return;
    const result = TeamStore.getState();
    if (!result.ok) { notify(result.error, true); return; }
    const task = result.data.tasks.find(row => row.id === id);
    if (!task) { loadView(); notify("수정할 할 일을 찾을 수 없습니다.", true); return; }
    editingId = id;
    render(result.data);
    for (const key of ["title", "description", "assigneeId", "dueDate", "priority"]) {
      form.elements.namedItem(key).value = task[key] ?? "";
    }
    titleInput.setCustomValidity("");
    heading.textContent = "할 일 수정";
    hint.textContent = "내용을 변경한 뒤 수정 저장을 누르세요. 진행 상태는 목록에서 변경할 수 있어요.";
    button.textContent = "수정 저장";
    cancel.hidden = false;
    baseline = JSON.stringify(readInput());
    notify("‘" + task.title + "’ 할 일을 수정하고 있습니다.");
    titleInput.focus();
  }
  function render(state) {
    const selected = assignee.value;
    assignee.replaceChildren(new Option("미지정", ""));
    state.members.forEach(member => assignee.add(new Option(member.name + (member.role ? " · " + member.role : ""), member.id)));
    if (state.members.some(member => member.id === selected)) assignee.value = selected;
    const selectedOwner = ownerFilter.value;
    ownerFilter.replaceChildren(new Option("전체 담당자", ""), new Option("미지정", "__unassigned__"));
    state.members.forEach(member => ownerFilter.add(new Option(member.name, member.id)));
    if (["", "__unassigned__", ...state.members.map(member => member.id)].includes(selectedOwner)) {
      ownerFilter.value = selectedOwner;
    }
    const names = new Map(state.members.map(member => [member.id, member.name]));
    const tasks = state.tasks.filter(matchesFilters)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    const fragment = document.createDocumentFragment();
    tasks.forEach(task => {
      const item = element("li", "task-item" + (task.id === editingId ? " is-editing" : ""), "");
      const badges = element("div", "badges", "");
      badges.append(element("span", "badge status-" + task.status, statuses[task.status]),
        element("span", "badge priority-" + task.priority, "우선순위 " + priorities[task.priority]));
      item.append(badges, element("h3", "", task.title));
      if (task.description) item.append(element("p", "task-description", task.description));
      item.append(element("p", "task-meta", "담당자 " + (names.get(task.assigneeId) || "미지정") + " · 마감일 " + (task.dueDate || "미정")));
      const controls = element("div", "task-status-control", "");
      const select = document.createElement("select");
      select.id = "task-status-" + task.id;
      select.className = "task-status-select";
      const label = element("label", "", "상태 변경");
      label.htmlFor = select.id;
      for (const [value, name] of Object.entries(statuses)) {
        select.add(new Option(name, value));
      }
      select.value = task.status;
      select.addEventListener("change", () => {
        const nextStatus = select.value;
        if (nextStatus === task.status) return;
        select.disabled = true;
        const result = TeamStore.updateTask(task.id, { status: nextStatus });
        if (!result.ok) {
          select.value = task.status;
          select.disabled = false;
          if (["NOT_FOUND", "INVALID_DATA", "UNSUPPORTED_VERSION", "READ_FAILED"].includes(result.code)) loadView();
          notify(result.error + " 상태를 변경하지 못했습니다.", true);
          return;
        }
        // 저장 성공 후 최신 데이터를 읽어 배지와 선택값을 함께 갱신합니다.
        if (loadView()) {
          notify("‘" + result.data.title + "’ 상태를 ‘" + statuses[result.data.status] + "’(으)로 변경했습니다.");
          (document.getElementById(select.id) || statusFilter).focus();
        } else {
          notify("상태는 저장했지만 목록을 다시 읽지 못했습니다. 저장 데이터 다시 읽기를 눌러 주세요.", true);
        }
      });
      controls.append(label, select);
      const edit = element("button", "secondary-button edit-task", task.id === editingId ? "수정 중" : "수정");
      edit.type = "button";
      edit.id = "edit-task-" + task.id;
      edit.setAttribute("aria-label", task.title + " 수정");
      edit.addEventListener("click", () => startEditing(task.id));
      controls.append(edit);
      const remove = element("button", "delete-task", "삭제");
      remove.type = "button";
      remove.setAttribute("aria-label", task.title + " 삭제");
      remove.addEventListener("click", () => {
        const editingThisTask = editingId === task.id;
        const warning = editingThisTask ? "\n이 할 일을 수정 중인 입력 내용도 사라집니다." : "";
        if (!window.confirm("‘" + task.title + "’ 할 일을 삭제할까요? 삭제하면 되돌릴 수 없습니다." + warning)) return;
        remove.disabled = true;
        const result = TeamStore.deleteTask(task.id);
        if (!result.ok) {
          remove.disabled = false;
          if (["NOT_FOUND", "INVALID_DATA", "UNSUPPORTED_VERSION", "READ_FAILED"].includes(result.code)) loadView();
          notify(result.error + " 삭제하지 못했습니다.", true);
          return;
        }
        // 삭제가 저장된 경우에만 목록과 수정 폼을 갱신합니다.
        if (editingThisTask) resetEditor();
        if (loadView()) {
          notify("‘" + task.title + "’ 할 일을 삭제했습니다.");
          if (editingThisTask) titleInput.focus();
          else (list.querySelector(".delete-task") || titleInput).focus();
        } else {
          notify("삭제는 저장했지만 목록을 다시 읽지 못했습니다. 저장 데이터 다시 읽기를 눌러 주세요.", true);
        }
      });
      controls.append(remove);
      item.append(controls);
      fragment.append(item);
    });
    list.replaceChildren(fragment);
    const filtered = ownerFilter.value !== "" || statusFilter.value !== "";
    document.getElementById("task-count").textContent = filtered ? tasks.length + " / 전체 " + state.tasks.length + "개" : tasks.length + "개";
    document.getElementById("empty-state").hidden = state.tasks.length > 0;
    document.getElementById("no-filter-results").hidden = state.tasks.length === 0 || tasks.length > 0;
    summary.hidden = false;
    summary.textContent = ownerFilter.selectedOptions[0].textContent + " · " + statusFilter.selectedOptions[0].textContent +
      " — 전체 " + state.tasks.length + "개 중 " + tasks.length + "개 표시";
  }
  // 원본 배열과 저장 데이터는 유지하고 화면에 보여 줄 항목만 고릅니다.
  function matchesFilters(task) {
    const ownerMatches = ownerFilter.value === "" ||
      (ownerFilter.value === "__unassigned__" ? task.assigneeId === null : task.assigneeId === ownerFilter.value);
    return ownerMatches && (statusFilter.value === "" || task.status === statusFilter.value);
  }
  function loadView() {
    const result = window.TeamStore ? TeamStore.getState() :
      { ok: false, error: "저장 기능 파일을 불러오지 못했습니다. 페이지를 새로고침해 주세요." };
    fields.disabled = !result.ok;
    filterFields.disabled = !result.ok;
    retry.hidden = result.ok;
    if (!result.ok) {
      list.replaceChildren();
      document.getElementById("empty-state").hidden = true;
      document.getElementById("no-filter-results").hidden = true;
      summary.hidden = true;
      document.getElementById("task-count").textContent = "조회 불가";
      notify(result.error, true);
      return false;
    }
    render(result.data);
    return true;
  }
  titleInput.addEventListener("input", () => titleInput.setCustomValidity(""));
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (submitting || fields.disabled) return;
    titleInput.setCustomValidity(titleInput.value.trim() ? "" : "할 일 제목을 입력해 주세요.");
    if (!form.reportValidity()) return;
    const input = readInput();
    const wasEditing = editingId !== null;
    submitting = true;
    button.disabled = true;
    button.textContent = "저장 중…";
    try {
      // 수정할 때는 내용 필드만 보내므로 기존 상태·ID·생성 시각이 유지됩니다.
      const result = wasEditing ? TeamStore.updateTask(editingId, input) : TeamStore.addTask(input);
      if (!result.ok) {
        notify(result.error + " 입력한 내용은 그대로 남아 있습니다.", true);
        message.focus();
        return;
      }
      resetEditor();
      if (loadView()) {
        const hiddenNotice = matchesFilters(result.data) ? "" : " 현재 필터 조건에 맞지 않아 목록에는 표시되지 않습니다.";
        notify("‘" + result.data.title + "’ 할 일을 " + (wasEditing ? "수정했습니다." : "등록했습니다.") + hiddenNotice);
        titleInput.focus();
      } else {
        notify("저장은 완료했지만 목록을 다시 읽지 못했습니다. 저장 데이터 다시 읽기를 눌러 주세요.", true);
      }
    } finally {
      submitting = false;
      button.disabled = false;
      button.textContent = editingId === null ? "할 일 등록" : "수정 저장";
    }
  });
  retry.addEventListener("click", () => {
    if (loadView()) notify("저장 데이터를 다시 읽었습니다.");
  });
  ownerFilter.addEventListener("change", loadView);
  statusFilter.addEventListener("change", loadView);
  resetFilters.addEventListener("click", () => {
    ownerFilter.value = "";
    statusFilter.value = "";
    loadView();
  });
  cancel.addEventListener("click", () => {
    const previousId = editingId;
    resetEditor();
    if (loadView()) {
      notify("수정을 취소했습니다. 저장된 내용은 변경되지 않았습니다.");
      document.getElementById("edit-task-" + previousId)?.focus();
    }
  });
  // 다른 탭의 변경을 읽어 화면을 갱신합니다. 동시 쓰기 충돌까지 해결하지는 않습니다.
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === window.TeamStore?.STORAGE_KEY) loadView();
  });
  loadView();
  baseline = JSON.stringify(readInput());
})();
