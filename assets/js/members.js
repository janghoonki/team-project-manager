// 담당: A · 이해담. 공통 TeamStore를 통해서만 팀원을 조회·저장합니다.
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const list = $("members-content"), dialog = $("member-dialog"), form = $("member-form");
  const statusLabels = { todo: "예정", doing: "진행 중", done: "완료" };
  let editingId = null, returnTarget = null;
  function node(tag, className, text = "") {
    const el = document.createElement(tag); el.className = className; el.textContent = text; return el;
  }
  const percent = tasks => tasks.length ? Math.round(tasks.filter(task => task.status === "done").length / tasks.length * 100) : 0;
  function message(text, error = false) {
    $("members-message").textContent = text; $("members-message").hidden = !text;
    $("members-message").classList.toggle("is-error", error);
  }
  function render() {
    const result = window.TeamStore?.getState();
    if (!result?.ok) {
      message(result?.error || "팀원 정보를 읽을 수 없습니다.", true);
      list.replaceChildren(); $("members-empty").hidden = true; $("add-member").disabled = true;
      for (const id of ["member-count", "assigned-count", "team-percent"]) $(id).textContent = "—";
      return;
    }
    const state = result.data; $("add-member").disabled = false;
    if ($("members-message").classList.contains("is-error")) message("");
    $("member-count").textContent = state.members.length + "명";
    $("assigned-count").textContent = state.tasks.filter(task => task.assigneeId !== null).length + "개";
    $("team-percent").textContent = percent(state.tasks) + "%";
    $("members-empty").hidden = state.members.length !== 0;
    const expandedIds = new Set([...list.querySelectorAll("details[open]")].map(el => el.closest("[data-member-id]").dataset.memberId));
    list.replaceChildren();
    state.members.forEach((member, index) => {
      const tasks = state.tasks.filter(task => task.assigneeId === member.id);
      const completed = tasks.filter(task => task.status === "done").length;
      const doing = tasks.filter(task => task.status === "doing").length;
      const progress = percent(tasks);
      const card = node("article", "member-card"); card.dataset.memberId = member.id;
      const header = node("div", "member-card-heading");
      const avatar = node("span", "member-avatar", Array.from(member.name).slice(0, 2).join("")); avatar.setAttribute("aria-hidden", "true");
      const identity = node("div", "member-identity");
      const title = node("h3", "", member.name); title.id = "member-heading-" + index;
      card.setAttribute("aria-labelledby", title.id);
      identity.append(title, node("p", "member-role", member.role || "역할 미지정"));
      const edit = node("button", "member-edit", "수정"); edit.type = "button";
      edit.setAttribute("aria-label", member.name + " 정보 수정"); edit.addEventListener("click", () => open(member.id, edit));
      header.append(avatar, identity, edit); card.append(header);
      const stats = node("dl", "member-stats");
      for (const [label, value] of [["담당 업무", tasks.length], ["진행 중", doing], ["완료", completed]]) {
        const group = node("div", ""); group.append(node("dt", "", label), node("dd", "", value + "개")); stats.append(group);
      }
      card.append(stats);
      const progressHeading = node("div", "member-progress-heading");
      progressHeading.append(node("span", "", "개인 진행률"), node("strong", "", progress + "%"));
      const bar = node("progress", "member-progress", progress + "%"); bar.max = 100; bar.value = progress;
      bar.setAttribute("aria-label", member.name + " 업무 진행률");
      card.append(progressHeading, bar);
      const details = node("details", "member-tasks"); details.open = expandedIds.has(member.id);
      details.append(node("summary", "", "담당 업무 보기 · " + tasks.length + "개"));
      if (!tasks.length) details.append(node("p", "member-no-tasks", "아직 배정된 업무가 없어요."));
      else {
        const taskList = node("ul", "member-task-list");
        tasks.forEach(task => {
          const item = node("li", "");
          const link = node("a", "member-task-title", task.title); link.href = "tasks.html?q=" + encodeURIComponent(task.title);
          const badge = node("span", "member-task-status is-" + task.status, statusLabels[task.status]);
          const date = node("span", "member-task-date", task.dueDate ? "마감 " + task.dueDate.replaceAll("-", ". ") : "마감일 미정");
          item.append(link, badge, date); taskList.append(item);
        }); details.append(taskList);
      }
      card.append(details); list.append(card);
    });
  }
  function open(id = null, trigger = $("add-member")) {
    const result = window.TeamStore?.getState();
    if (!result?.ok) { message(result?.error || "팀원 정보를 읽을 수 없습니다.", true); return; }
    const member = id ? result.data.members.find(row => row.id === id) : null;
    if (id && !member) { render(); message("해당 팀원이 없습니다. 최신 목록을 확인해 주세요.", true); return; }
    editingId = id; returnTarget = trigger; form.reset();
    $("member-name").value = member?.name || ""; $("member-role").value = member?.role || "";
    $("member-dialog-title").textContent = id ? "팀원 정보 수정" : "팀원 추가";
    $("save-member").textContent = id ? "수정 저장" : "팀원 추가";
    $("member-form-error").hidden = true;
    dialog.showModal(); $("member-name").focus();
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    const name = $("member-name").value.trim(), role = $("member-role").value.trim();
    const error = $("member-form-error"); error.hidden = true;
    if (!name || name.length > 30 || role.length > 80) {
      error.textContent = !name ? "이름을 입력해 주세요." : "이름은 30자, 역할은 80자 이내로 입력해 주세요.";
      error.hidden = false; (!name || name.length > 30 ? $("member-name") : $("member-role")).focus(); return;
    }
    $("save-member").disabled = true;
    const result = editingId ? window.TeamStore.updateMember(editingId, { name, role }) : window.TeamStore.addMember({ name, role });
    $("save-member").disabled = false;
    if (!result.ok) { error.textContent = result.error; error.hidden = false; return; }
    message(editingId ? "팀원 정보를 수정했어요." : "새 팀원을 추가했어요.");
    render(); dialog.close();
    // 공통 사이드바도 같은 페이지에서 최신 팀원 이름으로 갱신합니다.
    window.dispatchEvent(new Event("pageshow"));
  });
  dialog.addEventListener("close", () => {
    const current = [...list.querySelectorAll("[data-member-id]")].find(el => el.dataset.memberId === editingId);
    (returnTarget?.isConnected ? returnTarget : current?.querySelector("button") || $("add-member")).focus();
  });
  $("add-member").addEventListener("click", () => open());
  $("cancel-member").addEventListener("click", () => dialog.close());
  $("close-member-dialog").addEventListener("click", () => dialog.close());
  window.addEventListener("pageshow", render);
  window.addEventListener("storage", event => { if (event.key === null || event.key === window.TeamStore?.STORAGE_KEY) render(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
  render();
})();
