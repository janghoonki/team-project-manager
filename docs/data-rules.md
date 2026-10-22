# 데이터 규칙 v2 · D 연결 기능 통합안

이 문서는 네 사람이 함께 사용할 구현 기준 초안입니다. 수행 가이드가 지정한 스키마가 아니라, 현재 프로젝트 범위에 맞춰 정한 설계입니다.
**공통 저장 함수·할 일 관리·회의록·자료실을 구현했습니다.** v2는 제공된 화면 연결 요구사항을 반영한 D 구현안이며 팀 통합 시 B·C가 함께 검토합니다. 아래 규칙을 store.js에 적용했으며, 호출 방법은 [공통 함수 사용법](storage-api.md)을 참고하세요.

## 1. 저장 범위
- 한 브라우저의 같은 origin(프로토콜·호스트·포트)에서 한 프로젝트를 관리합니다.
- 저장 키는 `team-project-manager:state` 하나를 사용합니다.
- 값은 아래 전체 상태 객체를 JSON 문자열로 변환해 저장합니다.
- 키 이름은 고정하고 `schemaVersion` 숫자로 구조 버전을 구분합니다.
- localStorage를 직접 읽고 쓰는 코드는 store.js에만 둡니다.
- 페이지별 JS는 TeamStore 함수를 사용합니다. 모든 함수는 성공 시 { ok: true, data }, 실패 시 { ok: false, code, error }를 반환합니다.
- 예시 파일은 설명 자료입니다. 지금은 자동 로드하거나 저장하지 않습니다.
- GitHub는 소스 코드 공유용입니다. 브라우저 데이터는 GitHub로 전송되지 않습니다.
- 여러 탭의 동시 수정에 대한 트랜잭션·충돌 병합은 지원 범위가 아닙니다. 초기 시연은 한 탭에서 합니다.

## 2. 전체 구조
```javascript
{
  schemaVersion: 2,
  project: { /* 프로젝트 1개 */ },
  members: [],
  tasks: [],
  events: [],
  minutes: [],
  resources: []
}
```

최상위 키는 모두 존재해야 합니다. 목록이 비어 있으면 []이며 null이나 객체로 대신하지 않습니다.
[data/example-state.json](../data/example-state.json)에 모든 종류의 데이터 예시가 있습니다.

## 3. 공통 표기와 검증
| 구분 | 규칙 |
|---|---|
| 필드 이름 | 영문 camelCase, 문서와 동일하게 작성 |
| ID | 고유한 문자열. 생성 후 수정·재사용 금지 |
| ID 생성 | 저장 함수가 종류별 접두사와 UUID 또는 임의 128비트 값으로 생성 |
| 날짜 | 실제 존재하는 날짜인 YYYY-MM-DD. 날짜만 나타내며 시각으로 변환하지 않음 |
| 시각 | 24시간제 HH:mm. 필요 없는 경우 null |
| 타임스탬프 | createdAt·updatedAt: UTC ISO 8601 문자열, 예: 2026-09-29T00:00:00.000Z |
| 표시 시간대 | 날짜·행사 시각은 한국 기준(Asia/Seoul), 타임스탬프는 한국 시간으로 변환해 표시 |
| 필수 텍스트 | 앞뒤 공백 제거 후 빈 문자열 금지 |
| 선택 텍스트 | 내용이 없으면 빈 문자열 "" |
| 선택 날짜·시각·참조 ID | 값이 없으면 null. ""나 undefined로 대신하지 않음 |
| 배열 | 중복 참조 ID 금지, 내용이 없으면 [] |
| URL | 절대 http: 또는 https: URL만 허용. javascript:·data:·로컬 파일 경로 금지 |
| 화면 출력 | 입력 문자열은 textContent 등으로 출력. HTML 문자열로 직접 삽입하지 않음 |

모든 엔티티에는 id·createdAt·updatedAt이 있습니다. 아래 표의 필드는 이 공통 필드에 추가됩니다.
글자 수 제한은 JavaScript 문자열 length를 기준으로 적용합니다.
필수값·자료형·길이·enum·참조 무결성은 폼과 저장 함수 양쪽에서 확인합니다.
수정 시 createdAt은 유지하고 updatedAt만 갱신합니다. 과거 날짜 입력은 허용합니다.

## 4. 프로젝트: project
ID는 `project-main`으로 고정합니다. 별도 projectId를 각 데이터에 반복 저장하지 않습니다.

| 필드 | 자료형 | 필수 / 기본값 | 규칙 |
|---|---|---|---|
| name | string | 필수 | 1~100자 |
| description | string | "" | 최대 2,000자 |
| deadline | string 또는 null | null | 최종 마감 날짜 |

A가 대시보드에서 프로젝트 정보를 수정합니다. 프로젝트 삭제·여러 프로젝트 전환은 v2 범위에 없습니다.

## 5. 팀원: members
| 필드 | 자료형 | 필수 / 기본값 | 규칙 |
|---|---|---|---|
| name | string | 필수 | 1~30자, 동명이인 허용 |
| role | string | "" | 최대 80자, 역할 설명용 문자열 |

초기 팀원은 다음과 같습니다.

| id | name | role | 개발용 GitHub 계정 |
|---|---|---|---|
| member-a | 이해담 | A | Daldami |
| member-b | 장훈기 | B | janghoonki |
| member-c | 이지원 | C | ljw074178 |
| member-d | 임유정 | D | luj1123 |

role은 화면 표시용이며 접근 권한이 아닙니다. 추가 팀원은 A~D 이외의 역할도 입력할 수 있습니다.
GitHub 계정은 개발 역할 문서에서 관리하고 앱 로그인 정보로 사용하지 않습니다.

## 6. 할 일: tasks
| 필드 | 자료형 | 필수 / 기본값 | 규칙 |
|---|---|---|---|
| title | string | 필수 | 1~100자 |
| description | string | "" | 최대 2,000자 |
| assigneeId | string 또는 null | null | 존재하는 members.id 또는 미지정 |
| dueDate | string 또는 null | null | 마감 날짜 |
| priority | string | medium | low / medium / high |
| status | string | todo | todo / doing / done |
| sourceMinuteId | string 또는 null | null | 연결된 minutes.id, 선택 확장용 |

저장값과 표시 문구:
- todo = 예정, doing = 진행 중, done = 완료
- low = 낮음, medium = 보통, high = 높음

카드 위치·색상·필터 결과는 저장하지 않습니다. 상태와 우선순위에서 계산합니다.
회의록에서 등록한 후속 업무는 sourceMinuteId에 해당 회의록 ID를 저장합니다. 일반 할 일은 null입니다.

## 7. 직접 등록 일정: events
| 필드 | 자료형 | 필수 / 기본값 | 규칙 |
|---|---|---|---|
| title | string | 필수 | 1~100자 |
| date | string | 필수 | 일정 날짜 |
| time | string 또는 null | null | 시각 미정 또는 종일은 null |
| type | string | other | meeting / presentation / deadline / other |
| location | string | "" | 최대 200자, 장소 설명 |
| url | string | "" | 회의 링크 등, 입력 시 허용 URL |
| description | string | "" | 최대 2,000자 |

type 표시: meeting 회의 / presentation 발표 / deadline 제출 / other 기타.
캘린더는 events와 tasks.dueDate, project.deadline을 합쳐 표시합니다.
할 일 마감과 프로젝트 최종 마감은 events에 복사하지 않습니다.
달력에서 직접 등록 일정은 수정할 수 있고, 할 일 마감은 할 일 페이지로 이동해 수정합니다.
렌더링 구분용 키는 event:<id>, task:<id>, project:<id>처럼 만들되 저장 데이터에 추가하지 않습니다.
회의록의 회의 날짜만으로 별도 일정을 자동 생성하지 않습니다.

## 8. 회의록: minutes
| 필드 | 자료형 | 필수 / 기본값 | 규칙 |
|---|---|---|---|
| title | string | 필수 | 1~100자 |
| date | string | 필수 | 회의 날짜 |
| attendeeIds | string[] | [] | 존재하는 팀원 ID, 중복 금지 |
| authorId | string 또는 null | null | 작성자 팀원 ID 또는 미지정 |
| discussion | string | 필수 | 1~5,000자, 논의 내용 |
| decisions | string | "" | 최대 5,000자, 결정 사항 |
| followUpNotes | string | "" | 최대 5,000자, 후속 업무 메모 |
| eventId | string 또는 null | null | 연결된 events.id, 화면에서는 회의 종류의 일정 선택 |

작성자는 직접 선택하는 표시 정보이며 로그인 인증 정보가 아닙니다.
후속 업무 메모를 입력했다고 자동으로 할 일이 생기지 않습니다.
후속 할 일 만들기를 구현했습니다. 사용자가 명시적으로 등록하고 sourceMinuteId를 기록합니다.
이때 기존 tasks에서 sourceMinuteId로 연결 내역을 찾아 보여 줍니다. 별도 taskIds 배열을 회의록에 중복 저장하지 않습니다.
중복 클릭으로 중복 등록되지 않도록 처리합니다.
웹 회의록은 수업의 지정 HWP 양식 제출을 대체하지 않습니다.

## 9. 자료실: resources
| 필드 | 자료형 | 필수 / 기본값 | 규칙 |
|---|---|---|---|
| title | string | 필수 | 1~100자 |
| category | string | other | document / slide / reference / repository / other |
| url | string | 필수 | 허용 URL, 최대 2,000자 |
| description | string | "" | 최대 2,000자 |
| authorId | string 또는 null | null | 등록자 팀원 ID 또는 미지정 |
| taskId | string 또는 null | null | 연결된 tasks.id |
| minuteId | string 또는 null | null | 연결된 minutes.id |

표시: document 문서 / slide 발표 자료 / reference 참고 자료 / repository 코드 저장소 / other 기타.
파일 자체·비밀번호·토큰을 저장하지 않습니다. 링크의 공유 권한은 원래 서비스에서 관리합니다.
외부 링크를 새 탭으로 열 때 rel="noopener noreferrer"를 적용합니다.
일정의 url에도 최대 2,000자 제한을 동일하게 적용합니다.

## 10. 연결·삭제 규칙
- 연결은 이름이 아니라 ID로 합니다. 이름을 바꿔도 할 일 담당자가 유지되어야 합니다.
- 팀원 삭제: tasks.assigneeId, minutes.attendeeIds·authorId, resources.authorId에서 참조 중이면 삭제를 막습니다.
- 해당 팀원을 먼저 다른 팀원으로 변경하거나 미지정/참석자 제외로 수정한 뒤 삭제합니다.
- 회의록 삭제: 연결된 할 일의 sourceMinuteId와 자료의 minuteId를 null로 바꾸고 회의록만 삭제합니다.
- 할 일 삭제: 자료의 taskId를 null로 바꾸고 해당 할 일만 삭제합니다.
- 직접 등록 일정 삭제: 회의록의 eventId를 null로 바꾸고 해당 일정만 삭제합니다.
- 자료 삭제: 해당 자료만 삭제합니다. 원본 파일·업무·회의록은 유지합니다.
- 삭제와 관련 참조 해제는 전체 상태를 한 번 저장하는 작업으로 처리합니다. 저장에 실패하면 모두 기존 상태를 유지합니다.
- 삭제로 다른 엔티티가 수정되면 그 엔티티의 updatedAt도 갱신합니다.
- 사용자에게 삭제 의사를 확인한 다음 공통 저장 함수를 호출합니다.

## 11. 계산해서 표시할 값
다음 값은 별도로 저장하지 않습니다.

| 화면 값 | 계산 기준 |
|---|---|
| 전체 진행률 | 완료 할 일 / 전체 할 일 × 100, Math.round 사용. 0개이면 0% |
| 팀원 진행률 | 해당 assigneeId의 완료 / 전체 × 100. 0개이면 0% |
| 마감 지연 | dueDate가 한국 기준 오늘보다 이전이고 status가 done이 아님 |
| 오늘 마감 | dueDate가 한국 기준 오늘과 같고 status가 done이 아님 |
| 마감 임박 | 오늘을 포함해 이후 7일 범위(오늘~오늘+6일), 미완료 |
| 최종 마감 D-Day | 한국 기준 오늘과 project.deadline의 달력 날짜 차이. 마감이 없으면 미정 |
| 최근 변경 | updatedAt 내림차순, 동률이면 id 오름차순 |

날짜만 있는 값을 new Date("YYYY-MM-DD")로 만든 뒤 현지 시각을 섞어 계산하지 않습니다.
달력 날짜로 비교·계산하고 월말·연말·윤년 경계를 확인합니다.
화면상의 검색어·선택 필터·달력 표시 월은 v2 공통 저장 데이터에 포함하지 않습니다.

## 12. store.js의 동작 기준
1. getItem 결과가 null일 때만 초기 데이터 생성 대상으로 봅니다. 비어 있는 배열은 정상 데이터입니다.
2. sample-data.js는 초기 데이터 제공만 담당하고 localStorage를 직접 쓰지 않습니다.
3. JSON 파싱 실패나 알 수 없는 schemaVersion 발견 시 자동 초기화하거나 원본을 덮어쓰지 않습니다. 오류를 알립니다.
4. 쓰기 전 최신 상태를 읽고, 대상 항목만 변경하며 다른 목록을 보존합니다.
5. 입력을 검증하고 ID·타임스탬프를 생성한 뒤 전체 상태를 한 번 저장합니다.
6. 저장 차단·용량 초과 등으로 실패하면 성공 메시지나 완료 화면을 표시하지 않습니다.
7. 저장 성공 후 페이지가 다시 조회하고 화면을 갱신합니다. 페이지 이동 시에도 최신 데이터를 조회합니다.
8. 변경할 수 있는 필드만 허용하고 id·createdAt·schemaVersion의 임의 덮어쓰기를 막습니다.
9. 반환값과 함수 목록은 storage-api.md에 정의합니다.

위 기준을 store.js에 구현했습니다. 최초 실행에는 팀원 4명과 빈 목록만 생성하며 설명용 JSON의 가상 업무·회의를 자동으로 넣지 않습니다.

## 13. 규칙을 바꾸는 절차
1. 변경 이유와 영향 페이지를 적습니다.
2. B와 해당 페이지 담당자가 변경에 합의합니다.
3. 이 문서와 example-state.json, 저장 함수, 영향 페이지를 같은 변경에 반영합니다.
4. 저장된 기존 데이터가 있다면 변환 방법을 함께 만듭니다. 스키마 구조가 바뀌면 schemaVersion도 올립니다.
5. 할 일 등록 → 대시보드 → 캘린더 → 새로고침 흐름을 다시 확인합니다.

v2는 D의 연결 기능 구현안입니다. B·C와 공통 파일 변경을 함께 검토한 뒤 통합하며, 아직 구현하지 않은 A·C 개별 관리 기능은 완료로 표시하지 않습니다.

## 14. v1 → v2 자동 변환
1. 저장 키는 기존 `team-project-manager:state`를 유지합니다.
2. v1 데이터를 v1의 필드·참조·시간 형식으로 먼저 검증합니다.
3. 회의록에 `eventId: null`, 자료에 `taskId: null`, `minuteId: null`만 추가하고 schemaVersion을 2로 올립니다.
4. ID·본문·기존 참조·createdAt·updatedAt과 다른 목록은 그대로 유지합니다.
5. 변환된 전체 상태를 검증한 뒤 한 번 저장합니다. 쓰기에 실패하면 WRITE_FAILED를 반환하고 원래 문자열을 보존합니다. 손상·미지원 데이터는 초기화하지 않습니다.
6. v2 저장 데이터를 예전 v1 store.js로 열면 지원하지 않는 버전으로 표시됩니다. 팀 통합 때 store.js·sample-data.js와 D 변경 파일을 함께 반영합니다.
