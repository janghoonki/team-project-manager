// 담당: D · 임유정. 링크 자료 CRUD·검색·분류·업무와 회의록 연결.
(function () {
  "use strict";
  const ui = window.RecordsUI, { $, el, icon, button, link, options, notify } = ui;
  const categories = { document: "문서", slide: "발표 자료", reference: "참고 자료", repository: "코드 저장소", other: "기타" };
  const categoryIcons = { document: "note", slide: "slide", reference: "link", repository: "code", other: "folder" };
  const query = new URLSearchParams(location.search), form = $("resource-dialog-form");
  let state = null, editingId = null, detailId = null, category = "", authorFilter = "", submitting = false;
  let taskContext = query.get("taskId"), minuteContext = query.get("minuteId");
  const editor = ui.modal("resource-dialog", readInput), detail = ui.modal("resource-detail");
  function readInput() {
    return { title: $("resource-title").value.trim(), category: $("resource-category").value, url: $("resource-url").value.trim(),
      description: $("resource-description").value.trim(), authorId: $("resource-author").value || null,
      taskId: $("resource-task").value || null, minuteId: $("resource-minute").value || null };
  }
  function fresh() {
    const result = window.TeamStore?.getState();
    if (!result?.ok) { notify(result?.error || "저장 기능을 불러오지 못했습니다.", true); return false; }
    state = result.data; return true;
  }
  function openEditor(id = null) {
    if (!fresh()) return;
    const resource = id ? state.resources.find(row => row.id === id) : null;
    if (id && !resource) { notify("자료를 찾을 수 없습니다. 목록을 다시 확인해 주세요.", true); loadView(); return; }
    detail.finish(false); editingId = id; form.reset();
    options($("resource-author"), state.members);
    options($("resource-task"), state.tasks, "업무 연결 안 함");
    options($("resource-minute"), state.minutes, "회의록 연결 안 함");
    for (const [key, field] of Object.entries({ title: "title", category: "category", url: "url", description: "description", author: "authorId", task: "taskId", minute: "minuteId" })) {
      $("resource-" + key).value = resource?.[field] || (key === "category" ? "document" : "");
    }
    if (!resource) {
      $("resource-task").value = state.tasks.some(row => row.id === taskContext) ? taskContext : "";
      $("resource-minute").value = state.minutes.some(row => row.id === minuteContext) ? minuteContext : "";
    }
    $("resource-dialog-heading").textContent = resource ? "자료 수정" : "새 자료";
    $("resource-dialog-submit").textContent = resource ? "수정 저장" : "자료 저장";
    editor.open($("resource-title"));
  }
  function relationTags(resource) {
    const tags = el("div", "record-tags");
    const task = state.tasks.find(row => row.id === resource.taskId), minute = state.minutes.find(row => row.id === resource.minuteId);
    if (task) tags.append(link("할 일 · " + task.title, "tasks.html?id=" + encodeURIComponent(task.id), "record-tag"));
    if (minute) tags.append(link("회의록 · " + minute.title, "minutes.html?id=" + encodeURIComponent(minute.id), "record-tag"));
    return tags;
  }
  function renderDetail(id) {
    const resource = state.resources.find(row => row.id === id);
    if (!resource) { detail.finish(); notify("자료가 삭제되었거나 더 이상 존재하지 않습니다.", true); return false; }
    const body = $("resource-detail-body"), meta = el("p", "record-meta");
    meta.append(el("span", "record-tag", categories[resource.category]), el("span", "", "등록자 " + ui.memberName(state, resource.authorId)), el("span", "", "등록 " + ui.stamp(resource.createdAt)), el("span", "", "수정 " + ui.stamp(resource.updatedAt)));
    body.replaceChildren(el("h3", "record-detail-title", resource.title), meta, ui.messageSection("자료 설명", resource.description));
    const urlSection = el("section", "record-section");
    urlSection.append(el("h3", "", "자료 링크"), link(resource.url + " ↗", resource.url, "record-link", true)); body.append(urlSection);
    const related = el("section", "record-section"); related.append(el("h3", "", "연결된 업무와 회의록"));
    const tags = relationTags(resource); related.append(tags.childElementCount ? tags : el("p", "record-section-empty", "연결된 업무나 회의록이 없습니다.")); body.append(related);
    $("resource-detail-actions").replaceChildren(button("삭제", "record-danger", () => deleteResource(id)), button("닫기", "record-secondary", () => detail.finish()), button("자료 수정", "record-primary", () => openEditor(id)));
    return true;
  }
  function openDetail(id) { if (fresh() && renderDetail(id)) { detailId = id; detail.open(); } }
  function deleteResource(id) {
    if (!window.confirm("이 자료를 삭제할까요? 연결된 업무·회의록과 원본 파일은 유지됩니다.")) return;
    const result = TeamStore.deleteResource(id);
    if (!result.ok) { const message = el("p", "record-message is-error"); message.tabIndex = -1; message.setAttribute("role", "alert"); $("resource-detail-body").append(message); notify(result.error, true, message); return; }
    detail.finish(); detailId = null; if (loadView()) notify("자료를 삭제했습니다. 연결된 업무와 회의록은 유지됩니다.");
  }
  function renderCategories() {
    const focused = document.activeElement?.dataset.category;
    $("resource-categories").replaceChildren();
    for (const [key, label] of Object.entries({ "": "전체", ...categories })) {
      const node = button("", "category-button", () => { category = key; renderList(); });
      node.dataset.category = key; node.setAttribute("aria-pressed", String(category === key));
      node.append(document.createTextNode(label), el("span", "category-count", key ? state.resources.filter(row => row.category === key).length : state.resources.length));
      $("resource-categories").append(node); if (focused === key) node.focus();
    }
  }
  function renderContext() {
    const context = $("resource-context"); context.replaceChildren();
    if (!taskContext && !minuteContext) { context.hidden = true; return; }
    const task = state.tasks.find(row => row.id === taskContext), minute = state.minutes.find(row => row.id === minuteContext);
    const labels = [taskContext ? "할 일: " + (task?.title || "삭제된 업무") : "", minuteContext ? "회의록: " + (minute?.title || "삭제된 회의록") : ""].filter(Boolean);
    context.append(el("span", "", labels.join(" · ")), button("연결 필터 해제", "record-text-button", () => { taskContext = null; minuteContext = null; clearContextURL(); renderList(); })); context.hidden = false;
  }
  function clearContextURL() {
    const url = new URL(location.href); url.searchParams.delete("taskId"); url.searchParams.delete("minuteId"); url.searchParams.delete("action"); history.replaceState(null, "", url);
  }
  function card(resource) {
    const card = el("article", "resource-card category-" + resource.category); card.dataset.resourceId = resource.id;
    const header = el("div", "resource-card-header"), symbol = el("span", "resource-symbol"); symbol.append(icon(categoryIcons[resource.category]));
    header.append(symbol, el("span", "record-tag", categories[resource.category]));
    const title = el("h3"); title.append(link(resource.title + " ↗", resource.url, "resource-title", true));
    const domain = link("", resource.url, "resource-domain", true); domain.setAttribute("aria-label", resource.title + " 외부 링크 열기"); domain.title = resource.url;
    domain.append(icon("link"), el("span", "", new URL(resource.url).hostname));
    card.append(header, title, el("p", "resource-description", resource.description || "등록된 설명이 없습니다."), domain, relationTags(resource));
    const footer = el("div", "resource-card-footer"), person = el("span", "record-person");
    const author = ui.memberName(state, resource.authorId); person.append(el("span", "record-avatar", resource.authorId ? Array.from(author).at(-1) : "—"), el("span", "", author));
    const info = button("상세 · 수정", "resource-detail-button", () => openDetail(resource.id)); info.setAttribute("aria-label", resource.title + " 상세 · 수정");
    footer.append(person, el("time", "resource-created", ui.date(resource.createdAt.slice(0, 10))), info);
    // 등록일은 한국 날짜로 표시합니다.
    footer.querySelector("time").textContent = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date(resource.createdAt)).replaceAll("-", ".");
    footer.querySelector("time").dateTime = resource.createdAt; card.append(footer); return card;
  }
  function renderList() {
    const query = $("records-search").value.trim().toLocaleLowerCase("ko"), author = $("records-author").value, sort = $("records-sort").value;
    const visible = state.resources.filter(resource => (!category || resource.category === category) &&
      (!query || [resource.title, resource.description, resource.url].some(value => value.toLocaleLowerCase("ko").includes(query))) &&
      (!author || (author === "__unassigned__" ? resource.authorId === null : resource.authorId === author)) &&
      (!taskContext || resource.taskId === taskContext) && (!minuteContext || resource.minuteId === minuteContext));
    visible.sort((a, b) => (sort === "title" ? a.title.localeCompare(b.title, "ko") : sort === "updated" ? b.updatedAt.localeCompare(a.updatedAt) : b.createdAt.localeCompare(a.createdAt)) || a.id.localeCompare(b.id));
    $("resources-list").replaceChildren(...visible.map(card)); renderCategories(); renderContext();
    $("records-count").textContent = visible.length + " / 전체 " + state.resources.length + "개";
    $("records-empty").hidden = state.resources.length !== 0; $("records-no-results").hidden = !state.resources.length || visible.length > 0;
    $("resources-total").textContent = state.resources.length;
    $("resources-documents").textContent = state.resources.filter(row => ["document", "slide"].includes(row.category)).length;
    $("resources-linked").textContent = state.resources.filter(row => row.taskId || row.minuteId).length;
  }
  function loadView() {
    const ok = fresh(); $("new-record").disabled = !ok; $("records-retry").hidden = ok;
    for (const id of ["records-search", "records-author", "records-sort", "records-reset"]) $(id).disabled = !ok;
    if (!ok) {
      state = null; $("resources-list").replaceChildren(); $("resource-categories").replaceChildren(); $("resource-context").hidden = true;
      $("records-empty").hidden = true; $("records-no-results").hidden = true; $("records-count").textContent = "조회 불가";
      ["resources-total", "resources-documents", "resources-linked"].forEach(id => { $(id).textContent = "—"; }); return false;
    }
    options($("records-author"), state.members, "전체 등록자"); $("records-author").add(new Option("미지정", "__unassigned__"));
    if (authorFilter === "__unassigned__") $("records-author").value = authorFilter;
    renderList(); if (detail.dialog.open && detailId) renderDetail(detailId); return true;
  }
  function reset() {
    $("records-search").value = ""; $("records-author").value = ""; authorFilter = ""; category = ""; $("records-sort").value = "created";
    taskContext = null; minuteContext = null; clearContextURL(); if (state) renderList();
  }
  form.addEventListener("submit", event => {
    event.preventDefault(); if (submitting || !ui.validate(form)) return;
    // URL()는 javascript:도 파싱하므로 프로토콜을 추가로 검사합니다.
    let parsed;
    try { parsed = new URL($("resource-url").value.trim()); } catch { /* 아래에서 입력 오류 표시 */ }
    if (!parsed || !["http:", "https:"].includes(parsed.protocol) || !/^https?:\/\//i.test($("resource-url").value.trim())) {
      $("resource-url").setCustomValidity("http:// 또는 https:// 로 시작하는 링크를 입력해 주세요."); $("resource-url").reportValidity(); return;
    }
    submitting = true; $("resource-dialog-submit").disabled = true;
    try {
      const result = editingId ? TeamStore.updateResource(editingId, readInput()) : TeamStore.addResource(readInput());
      if (!result.ok) { notify(result.error + " 입력한 내용은 유지됩니다.", true, $("resource-dialog-error")); return; }
      editor.finish();
      if (loadView()) { reset(); notify(editingId ? "자료를 수정했습니다." : "자료를 등록했습니다."); openDetail(result.data.id); }
    } finally { submitting = false; $("resource-dialog-submit").disabled = false; }
  });
  ["new-record", "empty-new"].forEach(id => $(id).addEventListener("click", () => openEditor()));
  ["records-reset", "empty-reset"].forEach(id => $(id).addEventListener("click", reset));
  $("records-search").addEventListener("input", () => { if (state) renderList(); });
  ["records-author", "records-sort"].forEach(id => $(id).addEventListener("change", () => { authorFilter = $("records-author").value; if (state) renderList(); }));
  $("records-retry").addEventListener("click", () => { if (loadView()) notify("저장 데이터를 다시 읽었습니다."); });
  document.querySelectorAll("[data-record-icon]").forEach(node => node.replaceWith(icon(node.dataset.recordIcon)));
  ui.watch(loadView);
  if (loadView()) {
    if (query.get("id")) openDetail(query.get("id"));
    else if (query.get("action") === "new") {
      if ((taskContext && !state.tasks.some(row => row.id === taskContext)) || (minuteContext && !state.minutes.some(row => row.id === minuteContext))) notify("연결할 항목이 삭제되었습니다. 연결 없이 자료를 등록할 수 있습니다.", true);
      openEditor();
      const url = new URL(location.href); url.searchParams.delete("action"); history.replaceState(null, "", url);
    }
  }
})();
