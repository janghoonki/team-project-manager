# 역할과 파일 담당

최신 대화의 역할 분담을 반영했습니다. 과거 기획안의 역할표와 다를 경우 이 표를 개발 기준으로 사용합니다.

| 역할 | 이름 | GitHub | 담당 화면 | 페이지 파일 |
|---|---|---|---|---|
| A | 이해담 | Daldami | 대시보드, 팀원 관리 | index.html, members.html / dashboard·members CSS·JS |
| B · 팀장 | 장훈기 | janghoonki | 할 일 관리 | tasks.html / tasks CSS·JS |
| C | 이지원 | ljw074178 | 캘린더 | calendar.html / calendar CSS·JS |
| D | 임유정 | luj1123 | 회의록, 자료실 | minutes.html, resources.html / minutes·resources CSS·JS |

## 공통 파일
- B: store.js, sample-data.js, example-state.json, 데이터 규칙의 변경을 정리하고 통합을 진행합니다.
- C: 저장 함수의 날짜 처리와 페이지 연결을 함께 검토합니다.
- A: 공통 화면 스타일의 기준을 정리합니다. common.css 수정 전 팀원에게 영향을 알립니다.
- 전원: 자신의 기능 설명, 화면 설계, 검증 결과와 발표용 시연 자료를 작성합니다.
- 공통 HTML 메뉴는 현재 6개 파일에 동일하게 들어 있습니다. 메뉴 변경은 한 작업으로 6개를 함께 고칩니다.

## 파일 충돌을 줄이는 방법
1. 담당 페이지 HTML과 페이지별 CSS·JS를 중심으로 수정합니다.
2. 페이지별 CSS는 .page-tasks처럼 해당 body 클래스로 범위를 제한합니다.
3. 데이터 필드·enum·ID·저장 키는 각자 바꾸지 않습니다.
4. 공통 규칙 변경은 영향을 받는 담당자와 합의하고 문서·예시·관련 코드를 함께 변경합니다.
5. GitHub 연결 후에는 각자 작업 브랜치에서 개발하고 PR로 main에 통합합니다.
6. PR 작성자는 변경 이유, 영향 페이지, 직접 확인한 동작을 적습니다. B의 변경도 다른 팀원이 확인합니다.

## 각 페이지의 데이터 의존성
| 화면 | 조회하는 데이터 | 수정하는 데이터 |
|---|---|---|
| 대시보드 | project, tasks, members, events | project |
| 팀원 관리 | members, tasks | members |
| 할 일 관리 | tasks, members | tasks |
| 캘린더 | events, tasks, project | events |
| 회의록 | minutes, members | minutes |
| 자료실 | resources, members | resources |

회의록에서 후속 할 일 만들기는 선택 확장입니다. 도입하면 D도 공통 할 일 등록 함수를 사용하며, 데이터 규칙의 연결 필드를 따릅니다.

## 완료 여부
공통 저장 함수와 B의 할 일 등록·목록 조회·상태 변경·내용 수정(저장·취소)·삭제(확인창)·담당자 및 상태 필터(조건 초기화)를 구현했습니다.
다른 담당자의 페이지는 공통 레이아웃과 파일 자리까지 준비된 상태입니다.
담당 페이지의 JS가 주석만 있는 상태는 구현 완료가 아닙니다.
팀원 계정 초대·수락과 저장소 복제는 사용자 확인에 따라 완료된 상태입니다. 공통 코드 업로드 후 기존 복제 폴더를 최신화합니다.
