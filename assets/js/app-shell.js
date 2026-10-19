// 공통 셸은 저장된 프로젝트와 팀원을 읽기만 합니다.
(function () {
  "use strict";
  const projectName = document.querySelector("[data-shell-project]");
  const members = document.querySelector("[data-shell-members]");
  const status = document.querySelector("[data-shell-status]");
  const initials = name => Array.from(name).map(letter => {
    const value = letter.charCodeAt(0) - 0xac00;
    return value >= 0 && value <= 11171 ? "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(value / 588)] : letter.toUpperCase();
  }).slice(0, 3).join("");
  function renderIdentity() {
    const result = window.TeamStore?.getState();
    if (!result?.ok) {
      status.textContent = result?.error || "프로젝트 정보를 읽을 수 없습니다.";
      status.hidden = false;
      return;
    }
    projectName.textContent = result.data.project.name;
    members.replaceChildren();
    result.data.members.forEach(member => {
      const avatar = document.createElement("span");
      avatar.className = "initial-avatar";
      avatar.textContent = initials(member.name);
      avatar.title = member.name;
      avatar.setAttribute("role", "img");
      avatar.setAttribute("aria-label", member.name);
      members.append(avatar);
    });
    if (!result.data.members.length) members.textContent = "등록된 팀원이 없습니다.";
    status.hidden = true;
  }
  window.addEventListener("storage", event => {
    if (event.key === null || event.key === window.TeamStore?.STORAGE_KEY) renderIdentity();
  });
  window.addEventListener("pageshow", renderIdentity);
  renderIdentity();
})();
