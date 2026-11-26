// 담당: B 장훈기 / 검토: C 이지원
// 전체 사용법: docs/storage-api.md. localStorage 접근은 이 파일에서만 합니다.
(function (global) {
  "use strict";
  const STORAGE_KEY = "team-project-manager:state";
  const lists = ["members", "tasks", "events", "minutes", "resources"];
  const text = (max, required = false) => ({ kind: "text", max, required, default: "" });
  const date = (required = false) => ({ kind: "date", required, default: null });
  const ref = (list) => ({ kind: "ref", list, default: null });
  const choice = (values, fallback) => ({ kind: "choice", values, default: fallback });
  const url = (required = false) => ({ kind: "url", required, max: 2000, default: "" });
  const schemas = {
    project: { name: text(100, true), description: text(2000), deadline: date() },
    members: { name: text(30, true), role: text(80) },
    tasks: {
      title: text(100, true), description: text(2000), assigneeId: ref("members"), dueDate: date(),
      priority: choice(["low", "medium", "high"], "medium"),
      status: choice(["todo", "doing", "done"], "todo"), sourceMinuteId: ref("minutes")
    },
    events: {
      title: text(100, true), date: date(true), time: { kind: "time", default: null },
      type: choice(["meeting", "presentation", "deadline", "other"], "other"),
      location: text(200), url: url(), description: text(2000)
    },
    minutes: {
      title: text(100, true), date: date(true), attendeeIds: { kind: "refs", list: "members", default: [] },
      authorId: ref("members"), discussion: text(5000, true), decisions: text(5000), followUpNotes: text(5000),
      eventId: ref("events")
    },
    resources: {
      title: text(100, true), category: choice(["document", "slide", "reference", "repository", "other"], "other"),
      url: url(true), description: text(2000), authorId: ref("members"), taskId: ref("tasks"), minuteId: ref("minutes")
    }
  };

  class StoreError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }
  const fail = (message, code = "VALIDATION_ERROR") => { throw new StoreError(code, message); };
  const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const copy = (value) => JSON.parse(JSON.stringify(value));
  const owns = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

  // 날짜만 비교합니다. UTC/현지 시각 변환으로 날짜가 바뀌지 않게 합니다.
  function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split("-").map(Number);
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return year >= 1 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1];
  }
  function allowedKeys(value, allowed) {
    if (!object(value)) fail("입력은 객체여야 합니다.");
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) fail("허용하지 않는 필드입니다: " + key);
    }
  }
  function validateValue(field, value, rule, state) {
    const invalid = () => fail(field + " 값이 데이터 규칙에 맞지 않습니다.");
    switch (rule.kind) {
      case "text":
      case "url": {
        if (typeof value !== "string") invalid();
        value = value.trim();
        if (value.length > rule.max || (rule.required && !value)) invalid();
        if (rule.kind === "url" && value) {
          let parsed;
          try { parsed = new URL(value); } catch { invalid(); }
          if (!/^https?:\/\//i.test(value) || !["http:", "https:"].includes(parsed.protocol)) invalid();
        }
        return value;
      }
      case "date":
        if (!(value === null && !rule.required) && !validDate(value)) invalid();
        return value;
      case "time":
        if (value !== null && (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value))) invalid();
        return value;
      case "choice":
        if (!rule.values.includes(value)) invalid();
        return value;
      case "ref":
        if (value !== null && !state[rule.list].some(row => row.id === value)) invalid();
        return value;
      case "refs":
        if (!Array.isArray(value) || new Set(value).size !== value.length ||
            !value.every(id => state[rule.list].some(row => row.id === id))) invalid();
        return [...value];
      default: invalid();
    }
  }
  // v1은 먼저 원래 규칙으로 검증한 뒤 연결 필드만 추가합니다.
  function schemaFor(kind, version = 2) {
    if (version !== 1) return schemas[kind];
    const added = kind === "minutes" ? ["eventId"] : kind === "resources" ? ["taskId", "minuteId"] : [];
    return Object.fromEntries(Object.entries(schemas[kind]).filter(([key]) => !added.includes(key)));
  }
  function normalize(kind, input, state, complete = false, version = 2) {
    const schema = schemaFor(kind, version);
    allowedKeys(input, Object.keys(schema));
    const result = {};
    for (const [key, rule] of Object.entries(schema)) {
      if (complete && !owns(input, key)) fail("필드가 누락되었습니다: " + key);
      const value = owns(input, key) ? input[key] : rule.default;
      result[key] = validateValue(key, value, rule, state);
    }
    return result;
  }
  function validateState(state, version = 2) {
    if (!object(state)) fail("상태 객체가 없습니다.");
    if (state.schemaVersion !== version) fail("지원하지 않는 데이터 버전입니다. 기존 데이터는 유지됩니다.", "UNSUPPORTED_VERSION");
    allowedKeys(state, ["schemaVersion", "project", ...lists]);
    for (const list of lists) {
      if (!Array.isArray(state[list]) || state[list].some(row => !object(row))) fail(list + " 목록 형식이 잘못되었습니다.");
    }
    if (!object(state.project) || state.project.id !== "project-main") fail("프로젝트 정보가 잘못되었습니다.");
    const ids = new Set();
    for (const kind of ["project", ...lists]) {
      for (const row of kind === "project" ? [state.project] : state[kind]) {
        const schema = schemaFor(kind, version);
        allowedKeys(row, ["id", "createdAt", "updatedAt", ...Object.keys(schema)]);
        if (typeof row.id !== "string" || !row.id.trim() || ids.has(row.id)) fail("ID가 없거나 중복되었습니다.");
        ids.add(row.id);
        for (const key of ["createdAt", "updatedAt"]) {
          if (typeof row[key] !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(row[key]) ||
              !Number.isFinite(Date.parse(row[key])) || new Date(row[key]).toISOString() !== row[key]) fail("시간 형식이 잘못되었습니다.");
        }
        const fields = Object.fromEntries(Object.keys(schema).filter(key => owns(row, key)).map(key => [key, row[key]]));
        const normalized = normalize(kind, fields, state, true, version);
        for (const key of Object.keys(normalized)) {
          if (JSON.stringify(normalized[key]) !== JSON.stringify(row[key])) fail("저장 데이터 형식이 일치하지 않습니다: " + key);
        }
      }
    }
    return state;
  }
  function persist(state) {
    try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch { fail("브라우저에 저장하지 못했습니다. 저장 공간이나 사이트 저장 권한을 확인해 주세요.", "WRITE_FAILED"); }
  }
  function readState() {
    let raw;
    try { raw = global.localStorage.getItem(STORAGE_KEY); }
    catch { fail("브라우저 저장소를 읽을 수 없습니다. 사이트 저장 권한을 확인해 주세요.", "READ_FAILED"); }
    if (raw === null) {
      if (!global.TeamSampleData) fail("초기 데이터 파일을 불러오지 못했습니다.", "INITIALIZATION_ERROR");
      const initial = validateState(global.TeamSampleData.createInitialState());
      persist(initial);
      return initial;
    }
    let state;
    try {
      state = JSON.parse(raw);
      if (state && state.schemaVersion === 1) {
        validateState(state, 1);
        state.schemaVersion = 2;
        state.minutes.forEach(row => { row.eventId = null; });
        state.resources.forEach(row => { row.taskId = null; row.minuteId = null; });
      }
      validateState(state);
    }
    catch (error) {
      if (error.code === "UNSUPPORTED_VERSION") throw error;
      fail("저장 데이터가 손상되었거나 규칙과 다릅니다. 원본을 보존했습니다. 담당자에게 문의해 주세요.", "INVALID_DATA");
    }
    // 검증·저장 중 하나라도 실패하면 원본 v1 문자열은 그대로 남습니다.
    if (JSON.parse(raw).schemaVersion === 1) persist(state);
    return state;
  }
  function run(action) {
    try { return { ok: true, data: copy(action()) }; }
    catch (error) {
      return { ok: false, code: error.code || "UNEXPECTED_ERROR", error: error.code ? error.message : "처리 중 오류가 발생했습니다. 다시 시도해 주세요." };
    }
  }
  function newId(kind, state) {
    const prefix = { members: "member", tasks: "task", events: "event", minutes: "minute", resources: "resource" }[kind];
    if (!global.crypto || !global.crypto.getRandomValues) fail("고유 ID를 만들 수 없습니다. 로컬 웹서버로 실행해 주세요.", "ID_ERROR");
    const suffix = global.crypto.randomUUID ? global.crypto.randomUUID() :
      Array.from(global.crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    const id = prefix + "-" + suffix;
    if (lists.some(list => state[list].some(row => row.id === id))) fail("ID 생성이 겹쳤습니다. 다시 등록해 주세요.", "ID_ERROR");
    return id;
  }
  function add(kind, input) {
    return run(() => {
      const state = readState();
      const fields = normalize(kind, input, state);
      const now = new Date().toISOString();
      const item = { id: newId(kind, state), ...fields, createdAt: now, updatedAt: now };
      state[kind].push(item);
      validateState(state);
      persist(state);
      return item;
    });
  }
  function update(kind, id, changes) {
    return run(() => {
      const state = readState();
      const item = kind === "project" ? state.project : state[kind].find(row => row.id === id);
      if (!item) fail("수정할 항목을 찾을 수 없습니다.", "NOT_FOUND");
      allowedKeys(changes, Object.keys(schemas[kind]));
      const current = Object.fromEntries(Object.keys(schemas[kind]).map(key => [key, item[key]]));
      Object.assign(item, normalize(kind, { ...current, ...changes }, state), { updatedAt: new Date().toISOString() });
      validateState(state);
      persist(state);
      return item;
    });
  }
  function remove(kind, id) {
    return run(() => {
      const state = readState();
      const index = state[kind].findIndex(row => row.id === id);
      if (index < 0) fail("삭제할 항목을 찾을 수 없습니다.", "NOT_FOUND");
      if (kind === "members" && (state.tasks.some(row => row.assigneeId === id) ||
          state.minutes.some(row => row.authorId === id || row.attendeeIds.includes(id)) ||
          state.resources.some(row => row.authorId === id))) fail("사용 중인 팀원입니다. 담당자·작성자·참석자 연결을 먼저 변경해 주세요.", "IN_USE");
      if (kind === "minutes") {
        const now = new Date().toISOString();
        state.tasks.filter(row => row.sourceMinuteId === id).forEach(row => { row.sourceMinuteId = null; row.updatedAt = now; });
      }
      const unlink = (rows, field) => rows.filter(row => row[field] === id).forEach(row => {
        row[field] = null; row.updatedAt = new Date().toISOString();
      });
      if (kind === "minutes") unlink(state.resources, "minuteId");
      if (kind === "tasks") unlink(state.resources, "taskId");
      if (kind === "events") unlink(state.minutes, "eventId");
      state[kind].splice(index, 1);
      validateState(state);
      persist(state);
      return { id };
    });
  }

  const api = {
    STORAGE_KEY,
    getState: () => run(readState),
    getProject: () => run(() => readState().project),
    updateProject: changes => update("project", "project-main", changes)
  };
  for (const [list, singular, plural] of [
    ["tasks", "Task", "Tasks"], ["members", "Member", "Members"], ["events", "Event", "Events"],
    ["minutes", "Minute", "Minutes"], ["resources", "Resource", "Resources"]
  ]) {
    api["get" + plural] = () => run(() => readState()[list]);
    api["add" + singular] = input => add(list, input);
    api["update" + singular] = (id, changes) => update(list, id, changes);
    api["delete" + singular] = id => remove(list, id);
  }
  global.TeamStore = Object.freeze(api);
})(window);
