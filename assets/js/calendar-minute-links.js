// D와 C의 연결부: 일정 CRUD와 달력은 calendar.js가 담당합니다.
(function () {
  "use strict";
  const root = document.getElementById("calendar-minute-links"); if (!root) return;
  const node = (tag, text, className = "") => { const el = document.createElement(tag); el.textContent = text; el.className = className; return el; };
  function render() {
    const result = window.TeamStore?.getState(); root.replaceChildren(node("h2", "회의 일정과 회의록"));
    if (!result?.ok) { const error = node("p", result?.error || "회의 정보를 읽지 못했습니다."); error.setAttribute("role", "alert"); root.append(error); return; }
    const state = result.data, events = state.events.filter(row => row.type === "meeting").sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
    if (!events.length) root.append(node("p", "등록된 회의 일정이 없습니다. 일정에 회의가 등록되면 회의록과 연결할 수 있습니다."));
    const selectedId = new URLSearchParams(location.search).get("eventId");
    if (selectedId && !events.some(row => row.id === selectedId)) root.append(node("p", "연결된 회의 일정이 삭제되었거나 종류가 변경되었습니다."));
    const list = node("ul", "", "meeting-link-list");
    events.forEach(event => {
      const item = node("li", ""); if (event.id === selectedId) { item.className = "meeting-link-selected"; item.tabIndex = -1; }
      const copy = node("div", ""); copy.append(node("strong", event.title), node("span", event.date.replaceAll("-", ".") + (event.time ? " · " + event.time : "")));
      const records = state.minutes.filter(row => row.eventId === event.id);
      const actions = node("div", "", "meeting-link-actions");
      if (records.length) actions.append(node("span", "회의록 작성 완료", "meeting-recorded"));
      const links = records.length ? records.map(row => ({ text: row.title + " 보기", href: "minutes.html?id=" + encodeURIComponent(row.id) })) : [{ text: "회의록 작성", href: "minutes.html?eventId=" + encodeURIComponent(event.id) }];
      links.forEach(record => { const a = node("a", record.text); a.href = record.href; actions.append(a); });
      item.append(copy, actions); list.append(item);
    });
    root.append(list);
    const more = node("a", "모든 회의록 보기"); more.href = "minutes.html"; root.append(more);
  }
  window.addEventListener("storage", event => { if (event.key === null || event.key === window.TeamStore?.STORAGE_KEY) render(); });
  window.addEventListener("pageshow", render); render();
})();
