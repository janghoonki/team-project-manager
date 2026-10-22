# 공통 저장 함수 사용법

구현 파일: assets/js/store.js. 브라우저 전역 객체 이름은 TeamStore입니다.
localStorage를 직접 읽거나 쓰지 말고 아래 함수를 사용하세요.

## 페이지 연결 순서
```html
<script src="assets/js/sample-data.js" defer></script>
<script src="assets/js/store.js" defer></script>
<script src="assets/js/담당페이지.js" defer></script>
```

현재 HTML 6개에 앞의 공통 파일을 연결했습니다. 함수를 호출할 때만 저장소를 읽습니다.
최초 조회 시 저장 키가 없으면 팀원 4명과 빈 업무·일정·회의록·자료 목록을 저장합니다.
data/example-state.json은 설명용이고 자동으로 가져오지 않습니다.

## 모든 함수의 반환값
조회와 변경 모두 **성공이면 { ok: true, data: 결과 }, 실패이면 { ok: false, code, error }**를 반환합니다.
이전 대화의 배열 직접 반환 또는 task 속성은 개념 설명이었습니다. 실제 구현은 아래 data 형식으로 통일했습니다.
실패를 빈 목록으로 간주하지 말고 오류 문구를 표시하세요. 반환받은 data를 직접 바꾸어도 저장되지 않습니다.

```javascript
const result = TeamStore.getTasks();
if (result.ok) {
  const tasks = result.data;
  // tasks를 이용해 담당 화면을 그립니다.
} else {
  // result.error를 textContent로 표시합니다.
}
```

## 함수 목록
| 대상 | 조회 | 등록 | 부분 수정 | 삭제 |
|---|---|---|---|---|
| 전체 상태 | getState() | — | — | — |
| 프로젝트 | getProject() | — | updateProject(changes) | — |
| 팀원 | getMembers() | addMember(input) | updateMember(id, changes) | deleteMember(id) |
| 할 일 | getTasks() | addTask(input) | updateTask(id, changes) | deleteTask(id) |
| 일정 | getEvents() | addEvent(input) | updateEvent(id, changes) | deleteEvent(id) |
| 회의록 | getMinutes() | addMinute(input) | updateMinute(id, changes) | deleteMinute(id) |
| 자료 | getResources() | addResource(input) | updateResource(id, changes) | deleteResource(id) |

- 목록 조회의 data는 배열, 프로젝트·전체 조회는 객체입니다.
- 등록·수정의 data는 저장된 해당 항목입니다. 삭제는 { id: 삭제한ID }입니다.
- 입력 필드·필수값·기본값은 [데이터 규칙](data-rules.md)을 따릅니다.
- id·createdAt·updatedAt은 함수가 생성/관리합니다. 입력에 넣으면 실패합니다.
- 부분 수정은 바꿀 필드만 전달합니다. 지우려는 선택 텍스트는 "", 선택 날짜·참조는 null입니다.
- 존재하지 않는 ID 수정·삭제는 NOT_FOUND입니다.
- 삭제 확인 UI는 각 페이지가 담당합니다. 함수 자체는 사용자에게 확인 창을 띄우지 않습니다.

## 할 일 등록
```javascript
const result = TeamStore.addTask({
  title: "화면 설계",
  description: "",
  assigneeId: "member-b",
  dueDate: "2026-10-20",
  priority: "medium"
});
if (result.ok) {
  console.log(result.data.id); // 자동 생성된 고유 ID
  // 다시 조회하고 화면을 그립니다.
}
```

status를 생략하면 todo, sourceMinuteId를 생략하면 null입니다.
날짜 입력이 빈 문자열이면 화면 코드에서 null로 변환하세요.
한 번 클릭하면 하나의 업무가 등록됩니다. 제목이 같아도 별도 업무로 등록할 수 있습니다.

## 수정·삭제 예시
```javascript
const updated = TeamStore.updateTask(taskId, { status: "done" });
// UI에서 삭제 의사를 확인한 뒤:
const deleted = TeamStore.deleteTask(taskId);
```

할 일 화면의 상태 선택 메뉴는 updateTask(id, { status })를 사용합니다. 저장 실패 시 기존 선택값과 배지를 유지합니다.
할 일 화면의 ⋮ 수정 메뉴는 공용 모달에 기존 내용을 채우고, 수정 저장 시 updateTask(id, changes)로 내용 필드만 전달합니다.
수정 취소는 저장소를 변경하지 않습니다. 저장 실패 시 폼과 수정 모드를 유지합니다.
할 일 화면의 삭제 버튼은 확인창에서 동의한 경우에만 deleteTask(id)를 호출합니다.
삭제 성공 후 목록을 재조회합니다. 모달이 열리면 배경은 비활성화되므로 편집과 배경 삭제를 동시에 조작하지 않습니다.
원형 체크는 updateTask(id, { status })로 완료↔예정을 전환합니다. 진행 중 항목을 체크하면 완료가 됩니다.
다른 담당자의 페이지도 아직 기본 틀입니다. 함수 제공이 해당 화면 완성을 의미하지는 않습니다.

## 오류 코드
| code | 의미 / 대응 |
|---|---|
| VALIDATION_ERROR | 입력값·필드·참조 ID를 확인 |
| NOT_FOUND | 최신 목록을 읽고 대상 확인 |
| IN_USE | 팀원의 업무·회의록·자료 연결 해제 후 삭제 |
| READ_FAILED | 브라우저 저장소 읽기 권한 확인 |
| WRITE_FAILED | 저장 권한·용량 확인. 입력 폼 유지, 성공 표시 금지 |
| INVALID_DATA | 손상·규칙 위반 상태. 원본 유지, 담당자에게 확인 |
| UNSUPPORTED_VERSION | 지원하지 않는 버전. 원본 유지, 마이그레이션 검토 |
| INITIALIZATION_ERROR | sample-data.js 로드 확인 |
| ID_ERROR | 로컬 웹서버 실행·브라우저 확인 후 재시도 |
| UNEXPECTED_ERROR | 실행 오류 확인 |

손상된 데이터의 자동 삭제·초기화 함수는 제공하지 않습니다.
하나의 작업은 최신 상태를 읽고 검증한 다음 한 번의 저장으로 적용합니다.
localStorage는 서버 동기화나 다중 탭 트랜잭션을 지원하지 않습니다.

## 화면의 필터
제목 검색·담당자·상태·우선순위 필터는 getState() 결과의 tasks에 AND 조건을 적용해 표시합니다.
저장 함수에 필터 조건을 전달하거나 필터 결과를 다시 저장하지 않습니다.
담당자 미지정 조건은 assigneeId === null입니다. 전체 조건은 해당 필드를 제한하지 않습니다.
담당자·상태·우선순위 필터는 페이지 안에서만 유지되며 새로고침하면 초기화됩니다. 검색어는 tasks.html?q=검색어 진입 시 URL에서 초기 적용합니다. 새 업무나 변경한 상태가 현재 조건에 맞지 않으면 목록에서 제외됩니다.
조건 초기화는 검색어와 담당자·상태·우선순위 조건을 모두 비웁니다. 검색 패널은 Escape·닫기·바깥 클릭으로 닫습니다.
task-dates.js는 한국 날짜·그룹 계산 전용이며 저장소에 접근하지 않습니다. tasks.html에서 tasks.js보다 먼저 연결합니다.

## 검증 방법
Node.js가 설치된 환경에서 프로젝트 폴더 기준:
```sh
node --test tests/store.test.cjs tests/task-dates.test.cjs tests/dashboard-data.test.cjs
```

할 일 화면은 로컬 웹서버에서 tasks.html을 열고 등록 → 목록 표시 → 새로고침 유지 순서로 확인합니다.

## 읽기 전용 대시보드
index.html의 dashboard.js는 getState() 결과만 표시하며 add/update/delete API를 호출하지 않습니다. TeamStore의 최초 실행 초기화는 기존과 동일합니다.
dashboard-data.js는 task-dates.js 다음에 연결하며 월 이동·달력 칸·진행률·마감 임박 계산만 합니다. 저장 필드·스키마는 추가하지 않습니다.
모달의 priority와 assigneeId는 native radio group의 값이며, dueDate는 기존 date 입력의 YYYY-MM-DD 값입니다. 미지정 담당자·날짜는 기존대로 null로 변환합니다.

검색 패널의 결과 목록은 본문과 같은 필터 결과를 사용합니다. 항목 이동·강조는 DOM만 바꾸며 저장소는 수정하지 않습니다. 결과는 제목과 담당자·마감일을 textContent로 출력합니다.


## D 화면 연결 (v2)

회의록 입력에 `eventId`(일정 ID 또는 null), 자료 입력에 `taskId`·`minuteId`(각 ID 또는 null)를 사용할 수 있습니다. 기존 필드는 동일합니다.

```javascript
const meeting = TeamStore.addEvent({ title: "기획 회의", date: "2026-10-22", type: "meeting" });
if (meeting.ok) {
  const minute = TeamStore.addMinute({
    title: meeting.data.title, date: meeting.data.date, eventId: meeting.data.id,
    discussion: "화면 연결 논의", decisions: "자료를 업무와 연결", attendeeIds: ["member-d"]
  });
  if (minute.ok) {
    const task = TeamStore.addTask({ title: "자료 검토", sourceMinuteId: minute.data.id });
    if (task.ok) TeamStore.addResource({
      title: "참고 문서", url: "https://example.com/", taskId: task.data.id, minuteId: minute.data.id
    });
  }
}
```

참조 대상이 없으면 VALIDATION_ERROR이며 입력 내용은 각 화면에서 유지합니다. 일정·업무·회의록 삭제 시 관련 참조만 null로 바꾸며 연결된 다른 항목은 남깁니다. 참조 해제와 삭제를 한 번 저장합니다.

v1 데이터를 읽으면 먼저 검증한 뒤 v2로 변환합니다. 변환 저장 실패는 WRITE_FAILED, 손상은 INVALID_DATA로 반환하고 원본은 보존합니다. 이전 버전의 store.js와 혼용하지 마세요.

화면 이동 규약:
- `minutes.html?id=회의록ID`: 상세 열기
- `minutes.html?eventId=일정ID`: 연결된 회의록 열기, 없으면 해당 일정으로 작성
- `minutes.html?action=new`: 새 회의록
- `resources.html?id=자료ID`: 자료 상세 열기
- `resources.html?taskId=업무ID` 또는 `?minuteId=회의록ID`: 연결 자료 필터 (동시에 지정하면 AND)
- `resources.html?action=new&minuteId=회의록ID&taskId=업무ID`: 관련 항목을 미리 선택해 등록
- `tasks.html?id=업무ID`: 해당 할 일 수정/상세 모달과 출처·자료 표시
- `calendar.html?eventId=일정ID`: 회의록 연결 영역에서 해당 일정 강조

URL의 ID는 encodeURIComponent로 인코딩합니다. 존재하지 않는 ID는 오류 안내를 표시하며 새로운 데이터로 간주하지 않습니다.
