// 담당: B 장훈기. 저장은 store.js에서만 수행합니다.
(function (global) {
  "use strict";

  function createInitialState() {
    const now = new Date().toISOString();
    const names = [["a", "이해담"], ["b", "장훈기"], ["c", "이지원"], ["d", "임유정"]];
    return {
      schemaVersion: 2,
      project: {
        id: "project-main", name: "팀플 관리 웹", description: "", deadline: null,
        createdAt: now, updatedAt: now
      },
      members: names.map(([letter, name]) => ({
        id: "member-" + letter, name, role: letter.toUpperCase(), createdAt: now, updatedAt: now
      })),
      tasks: [], events: [], minutes: [], resources: []
    };
  }

  global.TeamSampleData = Object.freeze({ createInitialState });
})(window);
