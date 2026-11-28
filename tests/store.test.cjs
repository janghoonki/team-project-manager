// 실행: node --test tests/store.test.cjs (추가 패키지 없음)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");
const KEY = "team-project-manager:state";
function setup(memory = new Map()) {
  const flags = { read: false, write: false };
  const context = vm.createContext({
    URL, crypto: webcrypto,
    localStorage: {
      getItem(key) { if (flags.read) throw Error("blocked"); return memory.has(key) ? memory.get(key) : null; },
      setItem(key, value) { if (flags.write) throw Error("quota"); memory.set(key, value); }
    }
  });
  context.window = context;
  for (const file of ["sample-data.js", "store.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../assets/js", file), "utf8"), context);
  }
  return { api: context.TeamStore, memory, flags };
}
function data(result) { assert.equal(result.ok, true, result.error); return JSON.parse(JSON.stringify(result.data)); }
function bad(result, code) { assert.equal(result.ok, false); assert.equal(result.code, code); }

test("초기 데이터: 팀원 4명, 업무 없음; 새 실행에서도 저장 유지", () => {
  const { api, memory } = setup();
  assert.equal(data(api.getMembers()).length, 4);
  assert.equal(data(api.getTasks()).length, 0);
  const task = data(api.addTask({ title: " 화면 설계 ", assigneeId: "member-b", dueDate: "2028-02-29" }));
  assert.equal(task.title, "화면 설계");
  assert.equal(task.status, "todo");
  assert.equal(task.priority, "medium");
  assert.equal(task.sourceMinuteId, null);
  assert.match(task.id, /^task-/);
  assert.deepEqual(data(setup(memory).api.getTasks()), [task]);
});
test("검증 실패 시 기존 상태 유지: 제목/날짜/enum/참조/보호 필드", () => {
  const { api, memory } = setup();
  data(api.getState());
  const before = memory.get(KEY);
  for (const input of [
    { title: " " }, { title: "a".repeat(101) }, { title: 1 },
    { title: "x", dueDate: "2026-02-29" }, { title: "x", dueDate: "2026-04-31" },
    { title: "x", dueDate: "0000-01-01" }, { title: "x", dueDate: "" },
    { title: "x", status: "완료" }, { title: "x", priority: "urgent" },
    { title: "x", assigneeId: "missing" }, { title: "x", sourceMinuteId: "missing" },
    { title: "x", id: "overwrite" }, { title: "x", createdAt: "overwrite" }
  ]) { bad(api.addTask(input), "VALIDATION_ERROR"); assert.equal(memory.get(KEY), before); }
});
test("부분 수정과 삭제는 다른 목록 및 createdAt을 보존", () => {
  const { api } = setup();
  const event = data(api.addEvent({ title: "회의", date: "2026-10-10" }));
  const task = data(api.addTask({ title: "업무" }));
  const changed = data(api.updateTask(task.id, { status: "done" }));
  assert.equal(changed.createdAt, task.createdAt);
  assert.equal(changed.title, "업무");
  data(api.deleteTask(task.id));
  assert.deepEqual(data(api.getTasks()), []);
  assert.deepEqual(data(api.getEvents()), [event]);
  bad(api.deleteTask(task.id), "NOT_FOUND");
  bad(api.updateTask(task.id, { status: "done" }), "NOT_FOUND");
});
test("반환값 변경이 저장소를 직접 바꾸지 않음; 쓰기 전 최신 상태 읽기", () => {
  const { api, memory } = setup();
  const state = data(api.getState());
  state.members[0].name = "외부 변경";
  memory.set(KEY, JSON.stringify(state));
  data(api.addTask({ title: "새 업무" }));
  assert.equal(data(api.getMembers())[0].name, "외부 변경");
  const detached = api.getState().data;
  detached.members[0].name = "저장되지 않을 값";
  assert.equal(data(api.getMembers())[0].name, "외부 변경");
});
test("손상/미지원 버전/규칙 위반 상태는 읽기·쓰기 거부, 원본 보존", () => {
  for (const raw of ["{broken", "", JSON.stringify({ schemaVersion: 99 })]) {
    const { api, memory } = setup(new Map([[KEY, raw]]));
    assert.equal(api.getState().ok, false);
    assert.equal(api.addTask({ title: "x" }).ok, false);
    assert.equal(memory.get(KEY), raw);
  }
  const { api, memory } = setup();
  const state = data(api.getState());
  state.members[1].id = state.members[0].id;
  const raw = JSON.stringify(state);
  memory.set(KEY, raw);
  bad(api.getState(), "INVALID_DATA");
  assert.equal(memory.get(KEY), raw);
});
test("저장 차단·용량 부족은 실패로 반환, 이전 데이터 보존", () => {
  const { api, flags, memory } = setup();
  data(api.getState());
  const before = memory.get(KEY);
  flags.write = true;
  bad(api.addTask({ title: "저장 실패" }), "WRITE_FAILED");
  assert.equal(memory.get(KEY), before);
  flags.read = true;
  bad(api.getTasks(), "READ_FAILED");
});
test("초기 저장 실패도 성공으로 처리하지 않음", () => {
  const { api, flags, memory } = setup();
  flags.write = true;
  bad(api.getState(), "WRITE_FAILED");
  assert.equal(memory.size, 0);
});
test("참조 중인 팀원 삭제 금지; 연결 해제 후 삭제 가능", () => {
  const { api } = setup();
  const task = data(api.addTask({ title: "업무", assigneeId: "member-a" }));
  bad(api.deleteMember("member-a"), "IN_USE");
  data(api.updateTask(task.id, { assigneeId: null }));
  data(api.deleteMember("member-a"));
  assert.equal(data(api.getMembers()).length, 3);
});
test("회의록 삭제 시 할 일 유지 및 연결 해제", () => {
  const { api } = setup();
  const minute = data(api.addMinute({ title: "회의", date: "2026-10-01", discussion: "논의", attendeeIds: ["member-d"] }));
  const task = data(api.addTask({ title: "후속 업무", sourceMinuteId: minute.id }));
  bad(api.deleteMember("member-d"), "IN_USE");
  data(api.deleteMinute(minute.id));
  assert.equal(data(api.getTasks())[0].sourceMinuteId, null);
  assert.equal(data(api.getTasks())[0].id, task.id);
});
test("자료 URL·일정 시간·참석자 중복을 검사", () => {
  const { api } = setup();
  for (const url of ["javascript:alert(1)", "data:text/plain,x", "/relative", "file:///a"]) {
    bad(api.addResource({ title: "자료", url }), "VALIDATION_ERROR");
  }
  bad(api.addEvent({ title: "회의", date: "2026-10-01", time: "24:01" }), "VALIDATION_ERROR");
  bad(api.addMinute({ title: "회의", date: "2026-10-01", discussion: "논의", attendeeIds: ["member-a", "member-a"] }), "VALIDATION_ERROR");
  const resource = data(api.addResource({ title: "자료", url: "https://example.com/", authorId: "member-c" }));
  bad(api.deleteMember("member-c"), "IN_USE");
  data(api.updateResource(resource.id, { authorId: null }));
  data(api.deleteResource(resource.id));
});
test("모든 컬렉션 CRUD와 프로젝트 수정, ID 덮어쓰기 차단", () => {
  const { api } = setup();
  const member = data(api.addMember({ name: "추가 팀원" }));
  assert.equal(data(api.updateMember(member.id, { role: "검토" })).role, "검토");
  data(api.deleteMember(member.id));
  const event = data(api.addEvent({ title: "회의", date: "2026-10-01" }));
  data(api.updateEvent(event.id, { time: "09:30" })); data(api.deleteEvent(event.id));
  const minute = data(api.addMinute({ title: "회의", date: "2026-10-01", discussion: "논의" }));
  data(api.updateMinute(minute.id, { decisions: "결정" })); data(api.deleteMinute(minute.id));
  assert.equal(data(api.updateProject({ name: "변경 이름" })).name, "변경 이름");
  bad(api.updateProject({ id: "different" }), "VALIDATION_ERROR");
  assert.equal(data(api.getProject()).id, "project-main");
});
test("빈 목록은 정상 데이터: 초기 팀원과 업무를 다시 넣지 않음", () => {
  const { api, memory } = setup();
  const state = data(api.getState()); state.members = [];
  memory.set(KEY, JSON.stringify(state));
  assert.deepEqual(data(setup(memory).api.getMembers()), []);
  assert.deepEqual(data(api.getTasks()), []);
});
test("설명용 JSON 예시도 같은 스키마로 읽을 수 있음", () => {
  const raw = fs.readFileSync(path.join(__dirname, "../data/example-state.json"), "utf8");
  const { api } = setup(new Map([[KEY, raw]]));
  assert.equal(data(api.getState()).tasks.length, 1);
});

test("v1 저장 데이터를 검증 후 v2로 변환하며 기존 값·ID·생성시각 유지", () => {
  const legacy = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/example-state.json"), "utf8"));
  legacy.schemaVersion = 1;
  legacy.minutes.forEach(row => { delete row.eventId; });
  legacy.resources.forEach(row => { delete row.taskId; delete row.minuteId; });
  const raw = JSON.stringify(legacy), { api, memory } = setup(new Map([[KEY, raw]]));
  const migrated = data(api.getState());
  assert.equal(migrated.schemaVersion, 2); assert.equal(migrated.minutes[0].eventId, null);
  assert.equal(migrated.resources[0].taskId, null); assert.equal(migrated.resources[0].minuteId, null);
  assert.deepEqual(migrated.tasks, legacy.tasks); assert.deepEqual(migrated.project, legacy.project);
  assert.equal(migrated.minutes[0].createdAt, legacy.minutes[0].createdAt);
  assert.equal(JSON.parse(memory.get(KEY)).schemaVersion, 2);
  assert.deepEqual(data(setup(memory).api.getState()), migrated);
});

test("v1 변환 저장 실패·손상 데이터는 원본을 보존", () => {
  const { api } = setup(), legacy = data(api.getState()); legacy.schemaVersion = 1;
  const raw = JSON.stringify(legacy), upgraded = setup(new Map([[KEY, raw]]));
  upgraded.flags.write = true; bad(upgraded.api.getState(), "WRITE_FAILED"); assert.equal(upgraded.memory.get(KEY), raw);
  upgraded.flags.write = false; assert.equal(data(upgraded.api.getState()).schemaVersion, 2);
  legacy.members[0].name = " "; const broken = JSON.stringify(legacy), corrupt = setup(new Map([[KEY, broken]]));
  bad(corrupt.api.getState(), "INVALID_DATA"); assert.equal(corrupt.memory.get(KEY), broken);
});

test("일정·회의록·업무 삭제는 연결만 해제하고 다른 데이터를 보존", () => {
  const { api } = setup();
  const event = data(api.addEvent({ title: "회의", type: "meeting", date: "2026-10-22" }));
  const minute = data(api.addMinute({ title: "회의록", date: event.date, discussion: "논의", eventId: event.id }));
  const task = data(api.addTask({ title: "후속", sourceMinuteId: minute.id }));
  const resource = data(api.addResource({ title: "자료", url: "https://example.com/", taskId: task.id, minuteId: minute.id }));
  data(api.deleteEvent(event.id)); assert.equal(data(api.getMinutes())[0].eventId, null);
  data(api.deleteTask(task.id)); assert.equal(data(api.getResources())[0].taskId, null);
  const nextTask = data(api.addTask({ title: "다른 후속", sourceMinuteId: minute.id }));
  data(api.deleteMinute(minute.id)); assert.equal(data(api.getTasks())[0].id, nextTask.id);
  assert.equal(data(api.getTasks())[0].sourceMinuteId, null);
  const remaining = data(api.getResources())[0]; assert.equal(remaining.id, resource.id); assert.equal(remaining.minuteId, null);
  assert.equal(remaining.url, resource.url);
});

test("연결 삭제 저장 실패는 모든 연결과 항목을 원자적으로 유지", () => {
  const { api, flags, memory } = setup();
  const minute = data(api.addMinute({ title: "회의", date: "2026-10-22", discussion: "논의" }));
  data(api.addTask({ title: "후속 업무", sourceMinuteId: minute.id }));
  data(api.addResource({ title: "참고", url: "https://example.com/", minuteId: minute.id }));
  const before = memory.get(KEY); flags.write = true;
  bad(api.deleteMinute(minute.id), "WRITE_FAILED"); assert.equal(memory.get(KEY), before);
});

test("추가 연결 필드의 잘못된 ID는 저장을 거부", () => {
  const { api, memory } = setup(); data(api.getState()); const before = memory.get(KEY);
  bad(api.addMinute({ title: "회의", date: "2026-10-22", discussion: "논의", eventId: "missing" }), "VALIDATION_ERROR");
  bad(api.addResource({ title: "자료", url: "https://example.com/", taskId: "missing" }), "VALIDATION_ERROR");
  bad(api.addResource({ title: "자료", url: "https://example.com/", minuteId: "missing" }), "VALIDATION_ERROR");
  assert.equal(memory.get(KEY), before);
});
