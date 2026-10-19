# PR 설명 초안 — 할 일 칩 UI와 읽기 전용 대시보드

할 일 상태·속성 컨트롤을 Organizo 레퍼런스의 평평한 pill/칩 모양으로 정리하고, 대시보드 빈 틀을 저장된 업무 기반의 5개 읽기 전용 위젯으로 구현합니다. 등록·수정·삭제·상태·필터와 저장 스키마는 유지하며, 6개 페이지에서 검색과 새 할 일 진입을 연결합니다.

## 파일별 변경 (이번 수정 기준)

| 파일 | 변경 내용 | 담당 영향 |
|---|---|---|
| tasks.html | radio 속성 칩·오늘/내일·문서 체크 SVG, 모달 푸터 닫기 제거 | B |
| assets/css/tasks.css | 상태 pill 화살표/보더 제거, 칩·제목 링·컬럼 헤더·모바일 줄바꿈 | B |
| assets/js/tasks.js | 라디오 값/날짜 칩 동기화·포커스 유지, q 검색 URL 수신, 기존 TeamStore 저장 연결 | B |
| index.html | 대시보드 5개 위젯, 접근 가능한 숨김 제목, 담당 안내 보존, 공통 검색 form | **A 영역 변경** |
| assets/css/dashboard.css | 3열 위젯·달력·목록·진행률·반응형 실제 스타일 | **A 담당 파일 변경** |
| assets/js/dashboard.js | getState 읽기·안전한 DOM 표시·달 이동·자정/탭 복귀 갱신 | **A 담당 파일 변경** |
| assets/js/dashboard-data.js (신규) | 순수 날짜·정렬·집계 함수. 저장 접근 없음 | **A 영역 신규 파일** |
| members.html | h1 sr-only, 기존 문구/담당 안내 유지, 상단 검색 form | **A HTML 변경** |
| calendar.html | 같은 공통 셸/카드 정리와 검색 연결 | **C HTML 변경** |
| minutes.html, resources.html | 같은 공통 셸/카드 정리와 검색 연결 | **D HTML 변경** |
| assets/css/common.css | 검색 form 여백·빈 틀 카드, 중간 폭 사이드바 패딩 통일 | **공통 / A와 조율** |
| tests/browser.test.cjs | select 기반 입력을 칩 조작으로 교체, 키보드·저장 보존·대시보드·공통 검색 검증 | 공통 |
| tests/dashboard-data.test.cjs (신규) | 월 경계·윤년·임박 범위·진행률·빈 데이터·정렬 불변 | A 계산 검증 |
| README.md, docs/roles.md, docs/storage-api.md | 현재 구현 범위·연결·읽기 전용 집계·검증 명령 갱신 | 팀 공통 안내 |
| docs/design-stage4.md, 이 문서 | 구현 기준·테스트 변경 이유·시각 차이·PR 초안 | 검토 자료 |

**A·C·D 담당 CSS·JS 중 변경한 파일은 dashboard.css, dashboard.js와 신규 dashboard-data.js뿐입니다.**
members/calendar/minutes/resources의 CSS·JS는 이번 수정에서 변경하지 않았습니다. HTML·공통 CSS는 표의 영향 범위를 확인합니다.
store.js, sample-data.js, app-shell.js, task-dates.js, 데이터 예시와 필드/저장 키는 이번 수정에서 변경하지 않았습니다.

## 동작 기준
다른 페이지 검색은 Enter로 tasks.html?q=...에 이동합니다. 새 할 일은 tasks.html?action=new로 이동해 모달을 엽니다.
내 할 일은 현재 사용자 필드가 없어 프로젝트 전체의 마감순 5개입니다. 임박은 한국 날짜 기준 오늘~D+3 미완료, 전체 진행률은 완료/전체 반올림입니다.
기존 대비 속성 선택 수단만 radio 칩으로 바뀌었고, 저장 값은 동일합니다. 오늘·내일 버튼은 사용자가 요청한 날짜 입력 편의 기능입니다.

## 검증
- 저장/날짜/대시보드 순수 함수 테스트 26개 통과
- Playwright Chrome 브라우저 시나리오 22개 통과
- CRUD·취소·저장 실패·손상 원본 보존·필터 조합·KST 자정 회귀 검사 유지
- 6페이지 × 10개 너비의 가로 넘침 검사 및 1440px/모바일 비교 캡처
- git diff --check 통과

## 통합 전 확인
A가 이미 대시보드를 구현하고 있다면 이 브랜치의 index.html, dashboard.css, dashboard.js, dashboard-data.js와 먼저 비교합니다. 실제 프로젝트 업무·달력·집계 기준을 확인한 뒤 하나로 합칩니다. C/D는 자신의 HTML 상단 검색 form과 숨김 h1 변경만 확인하면 됩니다.

팀원에게 공유할 설명 초안:
“디자인 브랜치에서 공통 셸과 할 일 UI를 정리했고, 대시보드의 진행률·마감 임박·팀원 현황을 읽기 전용으로 연결했어. A 담당 파일도 바뀌어서 main에 합치기 전에 서로 구현한 부분을 비교하자. members/calendar/minutes/resources CSS·JS와 저장 규칙은 그대로야.”

이 문서는 PR에 붙일 초안입니다. PR 생성·푸시·팀원 메시지 전송을 수행했다는 의미가 아닙니다.
