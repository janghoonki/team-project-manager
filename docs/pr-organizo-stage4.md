# Organizo 스타일 공통 UI · 할 일 모달·검색 · 읽기 전용 대시보드

main의 기본 폼·목록 화면을 사이드바/상단 바/마감일별 카드와 등록·수정 모달로 재구성합니다. 검색창 아래에서 담당자·상태·우선순위를 조합하고 일치하는 업무로 이동할 수 있으며, 대시보드는 저장된 업무를 5개 읽기 전용 위젯으로 보여 줍니다.

## 주요 동작
- 등록·수정·삭제·세 상태 변경을 유지합니다. 원형 체크는 완료↔예정 전환이며, 진행 중 업무를 체크하면 완료됩니다.
- 오늘/내일/이번 주/이후/지난 마감/마감일 없음 그룹으로 표시합니다. 날짜 기준은 한국시간입니다.
- 모달은 native dialog와 라디오 칩을 사용하고, 작성 중 닫기 확인·Tab 가두기·Escape/X 닫기·포커스 복귀를 지원합니다.
- 검색 패널은 제목·담당자·상태·우선순위 AND 조건으로 제목/담당자/마감일/완료 체크를 표시합니다. ↑/↓·Enter·Escape와 일반 Tab 조작을 지원하며 선택한 행으로 스크롤·초점·2.5초 강조합니다.
- 다른 페이지 검색은 Enter로 tasks.html?q=...에 이동합니다. + 새 할 일은 tasks.html?action=new에서 모달을 엽니다.
- 대시보드는 월간 마감 달력, 프로젝트 전체 마감순 5개, 오늘~D+3 미완료 마감 임박, 팀원별 완료/전체, 전체 진행률을 표시합니다. 조회·월 이동으로 기존 데이터를 수정하지 않습니다.
- 모바일에서 메뉴는 한 줄 스크롤, 본문은 한 열, 필터 패널과 모달은 화면 안에서 스크롤합니다.

## 파일별 변경 및 담당 영향

| 파일 | 변경 내용 | 담당 영향 |
|---|---|---|
| assets/css/common.css | 오프화이트·흰 카드·노랑 토큰, 사이드바/상단 바, 초성 아바타, 반응형 공통 셸 | **공통 / A와 조율** |
| assets/js/app-shell.js (신규) | 프로젝트 이름·팀원 초성 읽기, 페이지 간 공통 표시 | 공통 |
| tasks.html | 마감 그룹·검색 결과 패널·아이콘 필터 3개·등록/수정 모달·접근성 설명 | B |
| assets/css/tasks.css | 행/pill/모달/칩/결과 패널/이동 강조·모바일 스타일, 제목 1px 포커스 링 | B |
| assets/js/tasks.js | 기존 TeamStore CRUD, 모달·필터·검색·키보드·결과 이동·자정 갱신 | B |
| assets/js/task-dates.js (신규) | 한국 날짜·상대 표시·마감 그룹 순수 계산 | B / 날짜 공통 |
| index.html | 대시보드 5개 위젯과 공통 셸, 내 할 일 sr-only 설명 | **A HTML 변경** |
| assets/css/dashboard.css | 대시보드 3열 카드·달력·진행률·반응형 스타일 | **A 담당 파일 변경** |
| assets/js/dashboard.js | getState 읽기·DOM 표시·달 이동·자정/탭 복귀 갱신 | **A 담당 파일 변경** |
| assets/js/dashboard-data.js (신규) | 월 이동·달력 칸·정렬·집계 함수, 저장 접근 없음 | **A 영역 신규 파일** |
| members.html | 공통 셸·검색 form·카드 정리·숨김 h1 | **A HTML 변경** |
| calendar.html | 공통 셸·검색 form·카드 정리·숨김 h1 | **C HTML 변경** |
| minutes.html, resources.html | 공통 셸·검색 form·카드 정리·숨김 h1 | **D HTML 변경** |
| tests/browser.test.cjs | 모달/메뉴/칩 구조에 맞춰 기존 회귀 검사 유지, 검색 결과/키보드/모바일 등 추가 | 공통 |
| tests/task-dates.test.cjs, tests/dashboard-data.test.cjs (신규) | 자정·월/연 경계·윤년·임박 범위·진행률·빈 데이터·정렬 불변 | 순수 계산 검증 |
| README.md, docs/roles.md, docs/storage-api.md | 현재 범위·역할·읽기 전용 기준·연결·검증 명령 | 팀 공통 안내 |
| docs/design-task-stage23.md, docs/design-stage4.md, docs/design-filter-panel.md, 이 문서 | 단계별 구현·검증 이유 및 최종 PR 설명 | 검토 자료 |

**A·C·D 담당 CSS·JS 중 바뀐 파일은 dashboard.css, dashboard.js와 신규 dashboard-data.js입니다.** members/calendar/minutes/resources CSS·JS는 변경하지 않았습니다. 팀원·캘린더·회의록·자료실은 공통 셸을 갖춘 빈 틀이며 각 관리 기능은 담당자가 구현해야 합니다.

store.js, sample-data.js, 데이터 예시, 저장 키·필드·스키마는 main 대비 변경하지 않았습니다. Pretendard v1.3.9 CDN을 사용하며 오프라인에서는 시스템 글꼴로 대체합니다.

## 검증
- node --test tests/store.test.cjs tests/task-dates.test.cjs tests/dashboard-data.test.cjs: **26개 통과**
- Playwright Chrome node tests/browser.test.cjs: **25개 시나리오 통과** (기존 22개 유지 + 검색 보완 3개)
- CRUD·수정 취소·저장 실패·손상 원본 보존·필터 AND 조합·KST 자정 회귀 검사 유지
- 결과 내용/완료 체크/빈 결과/우선순위·방향키/Enter/Escape/한글 조합·안전한 문자열·모바일 스크롤 이동 검사
- 6페이지 × 10개 너비 검사, 1440px 필터 레퍼런스 비교 및 390px 패널/모달 캡처
- 실제 Live Server 탭에서 확인용 1건 등록→수정→상태 변경→검색→삭제와 새로고침 유지를 확인. 삭제 확인은 사용자가 눌렀으며 이후 빈 목록을 재확인
- 제목 포커스 링은 1px #8a8478: 흰 입력창 3.72:1, 주변 모달 3.41:1
- git diff --check 통과

## 통합 전 확인
A가 별도 구현 중이라면 index.html, dashboard.css, dashboard.js, dashboard-data.js를 먼저 비교하고 중복 기능·집계 기준을 조율합니다. C/D는 자신의 HTML 공통 셸 변경을 확인합니다. 이 PR은 main에 직접 합치지 않고 검토합니다.

참고 이미지와 다른 부분은 한국어/초성 아바타, 실제 데이터에 있는 세 속성/필터, 초기화·표시 개수입니다. 결과 개수·현재 월에 따라 패널과 달력 배치가 달라집니다. 원본 로고·사진·카피·시간 트래킹·댓글을 복제하지 않습니다.
