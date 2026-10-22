# 팀플 관리 웹

HTML · CSS · JavaScript로 만드는 4인 팀 프로젝트입니다. 현재 구현은 **공통 셸·할 일 관리·대시보드와 D 담당 회의록·자료실**입니다. D 기능과 실행·통합 안내는 [D 구현 안내](docs/d-minutes-resources.md)를 참고하세요. 변경은 codex/organizo-shell 브랜치에서 검토하며 main 통합 전 A와 대시보드 변경을 조율합니다.

## 먼저 읽을 문서
1. [역할과 파일 담당](docs/roles.md)
2. [데이터 규칙 v2 · D 연결 기능 통합안](docs/data-rules.md)
3. [공통 저장 함수 사용법](docs/storage-api.md)
4. [데이터 예시](data/example-state.json)

## 현재 준비된 것
- 공통 메뉴와 각 담당자의 작업 영역을 갖춘 HTML 6개
- 공통 CSS, 페이지별 CSS·JavaScript 파일
- 검증·조회·등록·부분 수정·삭제를 처리하는 공통 저장 함수
- 할 일 공용 모달·마감 그룹 목록·검색/담당자/상태/우선순위 필터
- 읽기 전용 대시보드 5개 위젯과 6페이지 공통 셸
- 최초 실행 시 팀원 4명으로 시작하는 초기 데이터 모듈
- 데이터 규칙과 이를 따르는 JSON 예시

tasks.html에서 제목·상세 내용·담당자·마감일·우선순위를 입력해 등록할 수 있습니다.
새 할 일은 예정 상태로 저장되며 새로고침 후에도 유지됩니다.
각 할 일의 상태 변경 메뉴에서 예정·진행 중·완료를 선택하면 즉시 저장되고 배지에 반영됩니다.
상단의 + 새 할 일 버튼으로 모달을 열어 등록합니다. 목록의 ⋮ 메뉴에서 수정을 누르면 같은 모달에 기존 내용이 채워집니다.
제목·상세 내용·담당자·마감일·우선순위를 수정 저장하거나 취소할 수 있습니다. 작성 중 모달을 닫으면 버리기 확인창이 나옵니다.
수정 저장은 기존 ID·생성 시각·진행 상태를 유지합니다. 저장 실패 시 수정 중인 입력 내용이 남습니다.
⋮ 메뉴의 삭제를 누르면 확인창이 나옵니다. 확인 후 저장에 성공하면 목록과 개수가 갱신됩니다.
삭제 취소·저장 실패 시 기존 항목을 유지합니다. 모달에서 저장에 실패하면 작성한 내용이 그대로 남습니다.
대시보드는 읽기 전용 위젯을 구현했고, 회의록·자료실은 등록·조회·수정·삭제와 검색·연결을 구현했습니다. 팀원 관리·캘린더 본체는 기존 빈 틀을 유지하며, 캘린더에는 등록된 회의와 회의록을 잇는 읽기 전용 영역을 추가했습니다.
공통 함수는 모든 데이터 종류의 CRUD를 제공하며, 현재 할 일 등록·조회·내용 수정·삭제·상태 변경·필터 화면을 구현했습니다.
상단 제목 검색창에 포커스하면 아이콘이 붙은 담당자·상태·우선순위 필터 패널이 열립니다. 제목·담당자·상태·우선순위는 AND 조건입니다. 검색어가 있으면 패널의 할 일 섹션에 제목·담당자·마감일과 완료 체크를 표시합니다.
미지정 담당자도 선택할 수 있고 조건 초기화는 검색어·담당자·상태·우선순위를 모두 비웁니다.
오늘 / 내일 / 이번 주 / 이후 / 지난 마감 / 마감일 없음으로 그룹을 나눕니다. 기준 시간대는 한국, 이번 주의 끝은 일요일입니다.
원형 체크는 완료 상태에서 예정으로, 그 외 상태에서 완료로 바꿉니다. 기존 세 상태 선택 메뉴도 그대로 사용할 수 있습니다.
필터 결과가 없을 때와 저장된 할 일이 아예 없을 때 안내를 구분합니다. 개수에는 표시 수와 전체 수를 함께 보여 줍니다.
필터는 저장 데이터를 변경하지 않습니다. 일반 진입 후 새로고침하면 전체 보기로 돌아가고, q가 있는 URL로 진입하면 해당 검색어가 다시 적용됩니다. 모달이 열린 동안 배경은 조작할 수 없습니다.
키보드: ⋮ 메뉴는 방향키·Escape·Tab, 모달은 Tab/Shift+Tab·Escape와 닫기 버튼을 지원합니다. 닫으면 열었던 버튼으로 초점이 돌아갑니다.
검색 결과에서는 위아래 방향키로 이동하고 Enter로 본문 행에 이동·초점·2.5초 강조합니다. 검색창에서 Enter는 첫 결과로 이동하며, Escape는 패널을 닫고 검색창에 초점을 돌립니다. 한글 조합 중 Enter는 이동을 실행하지 않습니다.
구현·테스트 변경 내역은 [검색 패널 보완](docs/design-filter-panel.md), [4단계 기록](docs/design-stage4.md)을 참고하세요.
JavaScript 파일을 연결한 것만으로 과제의 JavaScript 구현 요건을 충족하는 것은 아닙니다.
각 담당자가 자기 페이지의 실제 인터랙션을 구현해야 합니다. D의 구현·검증 범위는 docs/d-minutes-resources.md에 기록했습니다.

## 실행
VS Code에서 이 폴더를 열고, Live Server 확장을 통해 tasks.html을 실행합니다.
HTML 파일을 더블클릭하는 대신 로컬 웹서버를 사용합니다.
한 컴퓨터에서 실행 주소를 통일하세요. localhost와 127.0.0.1, 다른 포트는 서로 다른 저장 공간을 사용할 수 있습니다.

Python이 설치되어 있다면 이 폴더에서 다음 명령으로도 확인할 수 있습니다.

```sh
python -m http.server 5500 --bind 127.0.0.1
```

브라우저 주소: http://127.0.0.1:5500/tasks.html
이 서버는 개발 파일을 제공하는 용도이며, 앱의 백엔드나 데이터베이스가 아닙니다.

## 폴더 안내
```text
team-project-manager/
  index.html                 A · 대시보드
  members.html               A · 팀원 관리
  tasks.html                 B · 할 일 관리
  calendar.html              C · 캘린더
  minutes.html               D · 회의록
  resources.html             D · 자료실
  assets/
    css/common.css           공통 스타일
    css/{페이지명}.css       담당 페이지 스타일
    js/store.js              공통 저장 기능 — 구현 완료
    js/sample-data.js        초기 팀원·빈 목록 제공 — 구현 완료
    js/{페이지명}.js         담당 페이지 인터랙션 — 할 일·회의록·자료실 구현
  data/example-state.json    규칙 설명용 데이터, 현재 자동 로드하지 않음
  docs/roles.md              역할·수정 담당
  docs/data-rules.md         필드·검증·연결·저장 규칙
  docs/storage-api.md        공통 함수 사용법
  tests/store.test.cjs       저장 함수 자동 검증
  tests/browser.test.cjs     기존 화면 독립 브라우저 검증 (Playwright 필요)
  tests/records.browser.test.cjs  D 화면과 연결 독립 브라우저 검증
  .gitignore
  README.md
```

## 개발 순서
1. 공통 폴더와 데이터 규칙 준비 — 완료
2. store.js 저장 함수 구현 — 완료, C와 팀 검토 예정
3. 작동하는 할 일 등록 구현 — 완료
4. GitHub에 공통 기준 공유 — 초기 코드 업로드
5. A·C·D가 담당 페이지 구현, 작은 기능부터 통합

## GitHub에서 시작하기
저장소: https://github.com/janghoonki/team-project-manager

처음 받는 팀원은 아래 명령으로 저장소를 복제합니다. 이미 복제했다면 기존 폴더에서 git pull --ff-only로 최신 코드를 받습니다.
작업 중인 변경이 있다면 먼저 커밋하거나 보관하고 pull하세요.

```sh
git clone https://github.com/janghoonki/team-project-manager.git
cd team-project-manager
```

이 저장소의 루트에 HTML과 assets가 있습니다. VS Code로 이 폴더를 열고 tasks.html을 Live Server로 실행하세요.
첫 화면 index.html은 저장된 업무를 읽는 대시보드입니다. 월간 마감 달력·내 할 일 5개·마감 임박·팀원별 현황·프로젝트 진행을 표시합니다. 내 할 일은 로그인 계정이 없어 프로젝트 전체 업무를 마감일 오름차순(지난 마감 포함, 날짜 없음은 뒤)으로 표시합니다. 마감 임박은 한국 날짜 기준 오늘~3일 뒤의 미완료 업무입니다.
다른 페이지의 상단 검색은 Enter로 tasks.html?q=검색어에 이동합니다. + 새 할 일은 tasks.html?action=new로 이동해 등록 모달을 엽니다.
모달의 우선순위·담당자는 방향키로 선택하는 라디오 칩이며, 오늘·내일 칩으로 날짜를 채울 수 있습니다. 상세 변경은 docs/design-stage4.md와 docs/pr-organizo-stage4.md에 정리했습니다.

| 담당 | 이름 | 주 담당 화면 |
|---|---|---|
| A | 이해담 (Daldami) | 대시보드·팀원 관리 |
| B · 팀장 | 장훈기 (janghoonki) | 할 일 관리·공통 저장 |
| C | 이지원 (ljw074178) | 캘린더 |
| D | 임유정 (luj1123) | 회의록·자료실 |

담당 파일은 docs/roles.md, 데이터 입력 규칙은 docs/data-rules.md, 함수 호출법은 docs/storage-api.md를 읽습니다.
GitHub는 코드를 공유합니다. 각자의 브라우저에 입력한 데이터는 기기 간 자동 공유되지 않습니다. D 기능은 기존 v1 데이터를 보존하며 v2로 자동 변환하므로, 팀 통합 시 store.js와 sample-data.js를 포함한 변경을 함께 반영하세요.

담당 페이지 개발은 작업 브랜치에서 시작하세요. 예를 들어:
```sh
git switch -c feature/dashboard
```
브랜치 이름 예시: A feature/dashboard, B feature/tasks, C feature/calendar, D feature/minutes-resources.
변경을 커밋·푸시한 뒤 main을 대상으로 PR을 만들고 다른 팀원이 확인한 다음 합칩니다.
store.js와 공통 데이터 규칙을 바꿀 때는 영향을 받는 담당자와 먼저 맞추세요.

## 저장 함수 검증
Node.js가 설치되어 있다면 다음 명령을 실행합니다.
```sh
node --test tests/store.test.cjs tests/task-dates.test.cjs tests/dashboard-data.test.cjs
```
브라우저 자동 검증은 별도로 Playwright 패키지와 Chrome이 있는 환경에서 `node tests/browser.test.cjs`와 `node tests/records.browser.test.cjs`로 실행할 수 있습니다.
기본 화면 실행과 저장 함수 검사에는 npm 패키지 설치가 필요하지 않습니다.

## 범위와 근거
- 수행 가이드: 각 페이지 HTML·CSS·JavaScript 사용, 4명 각각 최소 1페이지 구현, Bootstrap 등 활용 가능.
- 사용자와 합의한 범위: 프론트엔드 전용, 외부 AI API·백엔드·DB 없이 localStorage 이용.
- 초안의 Flask·로그인·파일 업로드는 미래 확장 아이디어이며 이번 구현 범위가 아닙니다. 자료실에는 파일의 공유 링크를 등록합니다.
- 아래 역할 및 데이터 구조는 대화에서 정한 협업 기준입니다. 수행 가이드가 지정한 데이터 구조가 아닙니다.
- 한 브라우저에서 한 프로젝트를 관리합니다. 다중 프로젝트·기기 간 동기화·실제 계정 권한은 구현 범위가 아닙니다.
- 웹 회의록 기능은 과제에서 요구하는 지정 HWP 회의록 제출을 대체하지 않습니다.

Pretendard v1.3.9를 jsDelivr CDN으로 불러옵니다. 연결이 안 되면 맑은 고딕·시스템 글꼴로 표시됩니다. JavaScript 기능은 외부 API·Bootstrap에 의존하지 않습니다.
