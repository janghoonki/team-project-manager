// D 페이지 공용 UI. 데이터 접근은 TeamStore만 사용합니다.
(function (global) {
  "use strict";
  const $ = id => document.getElementById(id);
  function el(tag, className = "", text = "") {
    const node = document.createElement(tag); node.className = className; node.textContent = text; return node;
  }
  const paths = {
    note: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7m-7 4h7"/>',
    folder: '<path d="M3 6h7l2 3h9v12H3zM3 6V3h7l2 3h9v3"/>',
    link: '<path d="m10 13 4-4m-6 6-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 2 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0"/>',
    slide: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="m8 22 4-5 4 5M7 9h10m-10 4h6"/>',
    code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 3l-4 18"/>',
    search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 6-7"/>'
  };
  function icon(kind = "note") {
    const node = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    node.setAttribute("viewBox", "0 0 24 24"); node.setAttribute("aria-hidden", "true");
    node.classList.add("record-icon"); node.innerHTML = paths[kind] || paths.note; return node; // 고정 SVG만 삽입
  }
  function button(text, className, action) {
    const node = el("button", className, text); node.type = "button"; node.addEventListener("click", action); return node;
  }
  function link(text, href, className = "record-link", external = false) {
    const node = el("a", className, text); node.href = href;
    if (external) { node.target = "_blank"; node.rel = "noopener noreferrer"; } return node;
  }
  function options(select, rows, placeholder = "미지정", label = row => row.title || row.name) {
    const previous = select.value; select.replaceChildren(new Option(placeholder, ""));
    rows.forEach(row => select.add(new Option(label(row), row.id)));
    if ([...select.options].some(option => option.value === previous)) select.value = previous;
  }
  function notify(text, error = false, target = $("records-message")) {
    target.textContent = text; target.hidden = false; target.classList.toggle("is-error", error);
    if (error) target.focus();
  }
  const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
  const date = value => value ? value.replaceAll("-", ".") : "미정";
  const stamp = value => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric" }).format(new Date(value));
  const memberName = (state, id) => state.members.find(row => row.id === id)?.name || "미지정";
  function messageSection(title, text) {
    const section = el("section", "record-section"); section.append(el("h3", "", title), el("p", "record-prose", text || "기록된 내용이 없습니다.")); return section;
  }
  function modal(id, read = null) {
    const dialog = $(id); let baseline = "", opener = null;
    function finish(restore = true) {
      dialog.close(); document.body.classList.toggle("has-record-dialog", !!document.querySelector("dialog[open]"));
      if (restore) {
        const target = opener?.isConnected && opener.getClientRects().length ? opener : $("new-record");
        if (target && !target.disabled) target.focus();
      }
    }
    function requestClose() {
      if (read && JSON.stringify(read()) !== baseline && !global.confirm("작성 중인 내용이 있습니다. 저장하지 않고 닫을까요?")) return;
      finish();
    }
    dialog.querySelectorAll("[data-close]").forEach(node => node.addEventListener("click", requestClose));
    dialog.addEventListener("cancel", event => { event.preventDefault(); requestClose(); });
    global.addEventListener("beforeunload", event => {
      if (dialog.open && read && JSON.stringify(read()) !== baseline) { event.preventDefault(); event.returnValue = ""; }
    });
    dialog.addEventListener("keydown", event => {
      if (event.key !== "Tab") return;
      const controls = [...dialog.querySelectorAll('a[href],button,input,select,textarea,[tabindex="0"]')].filter(node => !node.matches(":disabled") && node.getClientRects().length && node.tabIndex >= 0);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    });
    return {
      dialog, finish, requestClose,
      open(focus = null) {
        opener = document.activeElement; baseline = read ? JSON.stringify(read()) : "";
        dialog.querySelectorAll(".record-message").forEach(node => { node.hidden = true; });
        dialog.showModal(); dialog.scrollTop = 0; document.body.classList.add("has-record-dialog");
        (focus || dialog.querySelector("[autofocus],button,input"))?.focus();
      }
    };
  }
  function validate(form) {
    form.querySelectorAll("[required]").forEach(input => {
      input.setCustomValidity(input.value.trim() ? "" : "필수 내용을 입력해 주세요.");
    });
    return form.reportValidity();
  }
  document.addEventListener("input", event => { if (event.target.setCustomValidity) event.target.setCustomValidity(""); });
  function watch(refresh) {
    global.addEventListener("storage", event => { if (event.key === null || event.key === global.TeamStore?.STORAGE_KEY) refresh(); });
    global.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  }
  global.RecordsUI = Object.freeze({ $, el, icon, button, link, options, notify, today, date, stamp, memberName, messageSection, modal, validate, watch });
})(window);
