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
  function render(state) {
    const selected = assignee.value;
    assignee.replaceChildren(new Option("미지정", ""));
    state.members.forEach(member => assignee.add(new Option(member.name + (member.role ? " · " + member.role : ""), member.id)));
    if (state.members.some(member => member.id === selected)) assignee.value = selected;
    const names = new Map(state.members.map(member => [member.id, member.name]));
    const tasks = [...state.tasks].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    const fragment = document.createDocumentFragment();
    tasks.forEach(task => {
      const item = element("li", "task-item", "");
      const badges = element("div", "badges", "");
      badges.append(element("span", "badge", statuses[task.status]),
        element("span", "badge priority-" + task.priority, "우선순위 " + priorities[task.priority]));
      item.append(badges, element("h3", "", task.title));
      if (task.description) item.append(element("p", "task-description", task.description));
      item.append(element("p", "task-meta", "담당자 " + (names.get(task.assigneeId) || "미지정") + " · 마감일 " + (task.dueDate || "미정")));
      fragment.append(item);
    });
    list.replaceChildren(fragment);
    document.getElementById("task-count").textContent = tasks.length + "개";
    document.getElementById("empty-state").hidden = tasks.length > 0;
  }
  function loadView() {
    const result = window.TeamStore ? TeamStore.getState() :
      { ok: false, error: "저장 기능 파일을 불러오지 못했습니다. 페이지를 새로고침해 주세요." };
    fields.disabled = !result.ok;
    retry.hidden = result.ok;
    if (!result.ok) {
      list.replaceChildren();
      document.getElementById("empty-state").hidden = true;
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
    const values = new FormData(form);
    submitting = true;
    button.disabled = true;
    button.textContent = "저장 중…";
    try {
      const result = TeamStore.addTask({
        title: values.get("title").trim(),
        description: values.get("description").trim(),
        assigneeId: values.get("assigneeId") || null,
        dueDate: values.get("dueDate") || null,
        priority: values.get("priority")
      });
      if (!result.ok) {
        notify(result.error + " 입력한 내용은 그대로 남아 있습니다.", true);
        message.focus();
        return;
      }
      form.reset();
      if (loadView()) {
        notify("‘" + result.data.title + "’ 할 일을 등록했습니다.");
        titleInput.focus();
      } else {
        notify("등록은 완료했지만 목록을 다시 읽지 못했습니다. 다시 등록하지 말고 저장 데이터 다시 읽기를 눌러 주세요.", true);
      }
    } finally {
      submitting = false;
      button.disabled = false;
      button.textContent = "할 일 등록";
    }
  });
  retry.addEventListener("click", () => {
    if (loadView()) notify("저장 데이터를 다시 읽었습니다.");
  });
  // 다른 탭의 변경을 읽어 화면을 갱신합니다. 동시 쓰기 충돌까지 해결하지는 않습니다.
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === window.TeamStore?.STORAGE_KEY) loadView();
  });
  loadView();
})();
