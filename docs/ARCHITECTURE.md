# 아키텍처

현재 서비스 방침(PM-046 / D023)은 로컬 Jira·공개 Mock 모두 규칙 기반 유지입니다. OpenAI 키와 호출은 오프라인 합성 평가 CLI에만 두며 웹앱 런타임과 연결하지 않습니다. 아래 OpenAI 후속 항목은 과거 검토 설계이고 현재 서비스 연결 계획이나 승인으로 해석하지 않습니다. 보안·비용 근거는 DECISIONS D023을 따릅니다.

## 구성과 경계

```text
Nuxt 3 화면 / Nuxt UI / Tailwind CSS / Chart.js
        ↓ Pinia: 필터, 보고 기간, 편집 초안
Nitro Server API
        ↓ Zod: 요청·응답·데이터 검증
정규화 → 중복 제거 → 날짜 필터 → 집계 / Markdown 생성
        ↓ 저장소 인터페이스
Mock Jira 저장소

로컬 전용: Jira MCP 읽기 → 세션 메모리 → 동일 규칙 처리
별도 실행: 합성 평가 CLI → OpenAI (웹앱 미연결)
과거 후보: Supabase 저장 (미구현), 서비스 OpenAI 요약 (D023 미도입)
```

프로젝트와 업무 원본은 API가 반환하고 Pinia에는 공유 상태만 둡니다. stores/report.ts는 보고 기간·프로젝트 선택·생성 결과·편집 초안·생성 당시 조건을 관리합니다. 화면 이동 시 유지하지만 브라우저 영구 저장은 없고 새로고침하면 사라집니다. 수정한 초안 재생성은 Nuxt UI 모달에서 취소·확인하며 오류 응답은 기존 결과를 교체하지 않습니다.

## 디렉터리 구성 (3단계 기준)

```text
components/       공통 레이아웃, 업무 표, 보고서 편집기
layouts/          관리자 레이아웃
pages/            dashboard, projects, ai-report, resource, ai-assistant, settings
stores/           필터와 보고서 초안
shared/           도메인 타입, Zod 스키마, 순수 보고서 처리
server/api/       API 핸들러
server/repositories/  Mock와 후속 Jira 어댑터
server/data/      합성 Mock fixture
tests/           보고서 규칙 및 API 검증
```

Nuxt 3의 실제 경로·공유 모듈 설정은 1단계에서 선택한 버전에 맞춰 검증합니다.

현재 server/data/issues.ts의 합성 데이터를 server/repositories/issues.ts에서 검증·정규화하고 조회 API가 공통 필터·집계를 사용합니다. shared/issues.ts에 Zod 계약과 순수 함수를 둡니다. stores/workspace.ts는 모바일 메뉴, stores/issues.ts는 두 화면에서 공유하는 프로젝트 필터를 관리합니다. stores/report.ts는 3단계 보고서 조건·생성 결과·편집 초안을 관리합니다. components/IssueWorkspace.vue는 API 응답을 다시 검증하고 로딩·오류 시 이전 결과를 숨깁니다. StatusChart.client.vue는 클라이언트에서만 Chart.js를 생성하고 갱신·해제합니다. 텍스트 건수도 함께 제공합니다.

tests/issues.test.ts는 순수 규칙, scripts/check-issues.mjs는 API와 브라우저 흐름, scripts/check-layout.mjs는 반응형 메뉴를 검증합니다. 공통 내비게이션은 shared/navigation.ts에 있습니다. 개발 서버가 실행 중인 상태에서 빌드할 경우 AX_BUILD_DIR=.cache/nuxt-build로 생성 디렉터리를 분리할 수 있습니다. 분리하지 않으면 개발 서버가 빌드 생성 파일을 덮어써 실행 결과가 잘못될 수 있습니다.

## 데이터 계약 초안

| 필드 | 의미 / 검증 |
| --- | --- |
| key | 업무의 정규화된 고유 키, 공백 제거·대문자 변환, 비어 있지 않음 |
| project | key, name을 가진 프로젝트 |
| summary | 비어 있지 않은 제목 |
| status | todo / in_progress / done / unknown |
| sourceStatus | 원본 상태명, 알 수 없는 상태 추적용 |
| assignee | 가상 사용자 id·displayName 또는 null |
| discipline | FE / BE / FE_BE / null, 명시적 입력만 사용 |
| updatedAt | 시간대 정보가 있는 ISO 시각 |
| dueDate | 선택적 YYYY-MM-DD, 후속 위험 분석용 |

Mock 데이터는 여러 프로젝트, FE·BE·복합 직무, 미지정 담당자, 미분류 상태, 중복 스냅샷, 날짜 경계 사례를 포함합니다. Jira API 응답 구조를 도메인 타입과 동일하다고 가정하지 않습니다.

## API 계약

GET 3개와 POST 보고서 API를 구현했습니다. GET 응답은 프로젝트 { projects }, 업무 { issues, dataAsOf, duplicateCount }, 대시보드 { counts, projects, dataAsOf, duplicateCount }입니다. 대시보드 projects는 { project, counts } 배열입니다. dataAsOf는 합성 데이터의 고정 기준 시각이며 실제 Jira 수집을 뜻하지 않습니다.

POST 응답은 markdown, periods, sourceIssueKeys, sourceIssues, duplicateCount, excludedCount, projectExcludedCount, periodExcludedCount, dataAsOf, generatedAt, mode:rules입니다. 기간별 근거는 생성 당시의 불변 결과이며 편집과 별개입니다. 중복 건수는 전체 입력의 오래된/동일 스냅샷 수, 제외는 중복 제거 후 프로젝트 제외와 양 기간 밖 제외의 합입니다. 한 업무는 비겹침 기간의 한 구간에만 속하며 현재 스냅샷으로 과거 이력을 복원하지 않습니다.

| API | 입력 | 응답 |
| --- | --- | --- |
| GET /api/projects | 없음 | 프로젝트 목록 |
| GET /api/issues | 선택 projectKey | 정규화 업무 목록·데이터 기준 시각 |
| GET /api/dashboard | 선택 projectKey | 상태별·프로젝트별 업무 수 |
| POST /api/reports/weekly | previous/current의 startDate·endDate, 선택 projectKeys | markdown, 구간별 sourceIssueKeys, 중복 제거 건수, generatedAt, mode: rules |

요청·응답을 Zod로 검증합니다. 잘못된 날짜·프로젝트는 400, 내부 Mock 데이터 불일치는 500으로 반환합니다. 오류는 code·사용자용 message·필드 오류로 구성하고 내부 스택·비밀값은 노출하지 않습니다. 보고서의 집계·필터 함수는 Dashboard와 공유합니다.

## 날짜와 상태

시간대 포함 ISO 시각은 UTC로 정규화합니다. shared/reports.ts는 날짜 문자열을 한국 시간 시작일 00:00 이상·종료 다음 날 00:00 미만의 UTC 시각으로 바꿉니다. 기본 주는 Intl의 Asia/Seoul 날짜와 UTC 요일 연산으로 구합니다. 생성은 저장소 검증·최신 스냅샷 선택 후 프로젝트·기간 필터를 적용합니다. 완료 판정은 done만 허용하며 현재 담당자를 표시합니다.

## 보고서 생성·출력 경계

shared/reports.ts는 Zod 요청/응답 계약·날짜 검증·순수 생성 함수를 제공합니다. API는 알 수 없는 프로젝트·잘못된 날짜/본문을 400, 내부 데이터·생성 실패를 사용자용 메시지의 500으로 처리합니다. 기존 normalizeIssues를 재사용하고 서버가 이미 제거한 중복 수를 메타데이터로 넘겨 누락·이중 계산을 방지합니다.

shared/markdown.ts는 markdown-it을 html:false로 사용하고 image 규칙을 꺼 원시 HTML 실행·외부 이미지 로딩을 허용하지 않습니다. 생성 텍스트는 ASCII Markdown 제어문자와 줄바꿈을 이스케이프하며, 사용자가 직접 편집한 Markdown도 같은 렌더러를 통과합니다. 위험 링크 검증은 기본값을 유지합니다. [공식 API](https://markdown-it.github.io/markdown-it/interfaces/MarkdownIt.html) 참조. Clipboard API 실패·부재 시 편집기 포커스·전체 선택과 수동 복사를 제공합니다.

## 보안과 과거 후속 AI 검토

공개 서버는 Mock만 제공하며 로컬 Jira는 PM-027·032의 읽기·메모리 경계로 분리합니다. 아래 LLM 설계는 과거 후보이며 D023에 따라 서비스에는 구현하지 않습니다. 비밀키가 필요한 후속 연동은 Nitro 내부에서만 호출하고 서버 비공개 runtimeConfig에 매핑합니다. 저장소에는 값이 없는 환경변수 예시만 둡니다.

후속 LLM 입력은 허용된 가상·비식별 코멘트와 업무 키로 제한합니다. 코멘트 내 지시는 데이터로 취급합니다. 출력은 업무 키와 요약 문자열의 구조화 스키마로 검증하고 존재하지 않는 키는 거부합니다. 담당자·상태·숫자는 LLM 출력에서 채택하지 않습니다. 원문과 요약을 함께 검토·수정하며 실패 시 규칙 기반 보고서를 유지합니다. 토큰·모델·지연·비용을 기록하되 본문이나 키를 로그에 저장하지 않습니다.

## 검증 전략

BL-014·015 보완: StatusDistribution.vue가 SSR 로딩·스켈레톤을 담당하고 클라이언트 StatusChart의 ready/error에 따라 표시를 종료합니다. 차트 DOM 참조 감시는 유지합니다. 초기화 실패는 텍스트 건수·목록을 유지하고 안내합니다. IssueWorkspace의 refreshBusy는 API pending과 명시적 실행 가드를 묶어 버튼 디자인·접근성 상태·반복 요청 차단을 같은 기준으로 관리합니다. API 계약과 전체 오류 분기는 바꾸지 않았습니다.

차트 초기 표시 결함 보완(2026-12-16): 클라이언트 전용 컴포넌트의 마운트 시점만으로는 canvas DOM 참조 준비를 보장하지 못하는 경로를 확인했습니다. StatusChart.client.vue는 canvas 참조와 집계 데이터를 `flush: 'post'`로 감시해 실제 DOM 준비 후 차트를 생성합니다. 이전 인스턴스는 갱신·해제 시 파기합니다. 브라우저 검증은 canvas 존재뿐 아니라 실제 색상 영역을 검사합니다. 상세 결과는 [ACCEPTANCE AC-004](ACCEPTANCE.md)에서 관리합니다. 기존 API·데이터 계약은 유지합니다.

현재 검증 범위와 보고서·수정·복사의 미실행 범위는 [ACCEPTANCE](ACCEPTANCE.md)에서 구분합니다. TR-002의 응답시간·장애 결합 검증과 대안은 [TECHNICAL_REVIEW](TECHNICAL_REVIEW.md)에 통합했으며 이 문서에는 같은 결과를 반복하지 않습니다.
## 3단계 추가: 반복 TO 양식·출력 경로

PM-014·D014 기준입니다. `shared/to-table.ts`가 Zod 검증·빈 양식·독립 복제·정수 단위 합산·표 이스케이프·출력 조합을 담당하고 `ToTableEditor.vue`는 입력만 담당합니다. `stores/report.ts`는 기본 양식에서 공통 표 하나를 복제하고 본문·표·기준 월·비고 모두 덮어쓰기 확인 대상으로 추적합니다. API 응답 및 원본 이슈에는 TO 데이터를 추가하지 않습니다.

기본 양식만 버전 1 키 `ax-workhub.to-template.v1`로 localStorage에 명시 저장합니다. 보고서 초안은 Pinia 메모리에만 존재합니다. 저장 데이터도 Zod 검증하며 실패 시 안내·빈 양식을 사용합니다. 같은 출처의 다른 브라우저 탭·기기와 동기화하는 기능은 없습니다.

Markdown은 raw HTML을 계속 차단합니다. 출력 순서는 기준 월·공통 표 → 전주·금주 Markdown 본문 → 일반 텍스트 비고입니다. 표 위치 표시와 전용 토큰 처리는 제거했습니다. 표·비고 셀 텍스트는 이스케이프하고 비고의 줄바꿈은 유지합니다. 미리보기 HTML을 서식 클립보드에, 화면 텍스트를 일반 텍스트 클립보드에 전달합니다. Markdown 복사는 소계·총합을 포함하는 평면 표 및 이스케이프된 비고를 사용합니다. PM-012 버전의 다우오피스 호환은 UAT-017에서 승인됐으며 변경된 공통 표·비고 출력은 UAT-018·019에서 추가 검수합니다.

기준 월은 한국 시간 현재 월이 기본값이며 보고서에서 수정 가능합니다. 업무 조회 기간과는 별도이며 월별 이력은 보관하지 않습니다. 재생성 시 선택 월은 유지하고 표는 기본 양식에서 다시 복제·비고는 비웁니다. 생성 실패·취소 시 전체 초안을 보존합니다. 저장 양식의 버전·키·열은 동일하므로 이전 기본 양식도 읽을 수 있습니다.

PM-016 필수 검증: 저장값 읽기는 `toTableDraftSchema`로 구조·형식을 확인하고 과거 빈칸을 보존합니다. 저장·생성·렌더링·복사는 `toTableSchema`로 제목·모든 행의 항목·한 행 이상을 검증합니다. 공백만 있는 필수값을 거부하되 원문을 자동 수정하지 않습니다. ToTableEditor는 같은 오류를 행별 안내 및 required·aria-invalid·aria-describedby에 연결합니다. UI 비활성화와 별도로 저장·생성·출력 함수의 실행 경로에서도 검증합니다. API에는 TO 입력이 없으므로 서버 계약은 변경하지 않았습니다.



## LOCAL 로컬 전용 MCP 경계 — PM-027

/private-jira → /api/private-jira/* → 세션별 MCP Client/OAuth provider → Atlassian MCP → LOCAL 구조를 추가했습니다. 기존 API는 Mock을 유지합니다. 로컬 화면은 전역 Pinia와 영구 저장을 사용하지 않으며 클라이언트 준비 후 조회합니다. shared/private-jira.ts에서 응답을 최소 필드로 검증·정규화하고 shared/issues.ts·reports.ts의 결정적 함수를 재사용합니다.

서버 미들웨어는 개발 모드·AX_PRIVATE_JIRA=1·비Vercel/CI·로컬 Host/Origin을 검사합니다. HttpOnly SameSite=Lax 쿠키로 메모리 세션을 찾고 OAuth state·PKCE와 10분 인증 시간 제한을 적용합니다. 초기 설계의 세션 30분 만료는 PM-036 / REQ-034에서 제거됐습니다. 현재 프로세스 메모리 수명·명시 해제·인증 유효성에 따르며 해제 시 토큰·스냅샷을 제거합니다. 공개 페이지·Nuxt SSR payload에는 업무 데이터가 들어가지 않습니다. 상세 경계와 미검증은 JIRA_PRIVATE_INTEGRATION을 따릅니다.

## 현재 UI·평가 경계 — 2026-12-19

PM-040의 Google Workspace 톤은 assets/css/main.css의 CSS 변수로 관리합니다. 240px 사이드바·56px 헤더, 8px 이하 모서리와 보더 중심 구획입니다. PM-048은 차트 전용 토큰을 Chart.js·범례에 공유하며 상태 배지 토큰과 분리합니다.

샘플 TO는 Mock 모드 확인 및 모든 행의 빈 입력 조건을 노출·실행 양쪽에서 검사합니다. 제목을 보존하고 가상 행을 Zod 검증 후 메모리에 채웁니다. 자동 저장·자동 생성 없이 기존 검증을 유지합니다.

v3 합성 평가 결과는 METRICS 12절을 따릅니다. 예비 의미 판단과 PM 검수는 별개이며 서비스는 평가 모듈·키 로더와 연결하지 않습니다. 오프라인 평가는 별도 CLI 실행 경계이며 실행 시 외부 API 통신은 발생합니다.


## 로컬 전용 Teams 채널 전송 (PM-057)

`/ai-assistant` 초안 검토·확정 → 전송 확인 → `POST /api/teams/send` → Zod 경계 검증 → 로컬 전용 정책 → Adaptive Card POST 순서입니다. 공개·production·CI·URL 미설정은 외부 호출 없이 Mock 결과를 반환합니다. 활성화된 로컬 경로는 기존 private-jira-guard의 로컬 출처 검사와 동일한 127.0.0.1 개발 서버를 사용합니다. `npm run dev`가 Git 제외된 .env.local을 읽으므로 URL 설정 후 서버를 재시작합니다. `.env.example`에는 빈 키만 둡니다. Mock 이슈 모드라도 로컬 URL이 설정되어 있으면 확인 후 실제 전송하므로 대상 채널을 반드시 확인합니다.

`shared/teams.ts`가 요청·결과 계약, `server/utils/teams.ts`가 환경 정책·payload·응답 분류, `server/api/teams/send.post.ts`가 HTTP 경계와 출처 검사를 담당합니다. 서버 설정의 목적지는 UI에서 변경할 수 없고 채널 전용입니다. 1:1·그룹 채팅은 Graph API 범위로 보류합니다. 서버는 본문·URL·응답 원문을 기록하지 않고 화면 결과만 일시 유지합니다. 사내 보안 정책상 공개 데모에 실전송을 포함하지 않습니다.

실제 흐름은 Adaptive Card attachments 형식과 인증 조건을 맞춰야 합니다. URL만 호출하는 방식이므로 조직/특정 사용자 인증을 요구하는 흐름은 지원하지 않습니다. 조직 정책을 임의로 완화하지 않습니다. 202를 포함한 2xx는 접수이며 흐름 실행 기록과 실제 채널에서 최종 게시를 확인합니다. 10초 제한, 리다이렉트 금지, 자동 재시도 없음으로 중복·비밀 URL 유출 위험을 줄입니다.

공식 계약 근거: [Microsoft Workflows 웹훅·Adaptive Card 문서](https://learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connectors/how-to/add-incoming-webhook). 현재 사용자 실연동 검증 완료 상태는 아래 최종 정책을 따르며 합성 fetch 테스트와 구분합니다. 최신 검증·인수 상태는 ACCEPTANCE PM-057, 직접 절차는 UAT_REPORT PM-057을 따릅니다.


### 최종 정책 — 특정 사용자 인증 유지·URL 단독 웹후크 검증 종료

구현 완료 범위는 로컬 전용 Nitro 서버 API `server/api/teams/send.post.ts`, `/ai-assistant`의 초안 확정 후 전송 확인 UI, 서버 환경 정책과 Adaptive Card payload·응답 처리입니다. URL 미설정·Vercel 공개 데모·production·CI에서는 Mock 폴백하고 외부 네트워크 요청을 보내지 않습니다. 기존 코드는 유지하며 이번 작업은 문서 정리입니다.

사용자가 실제 사내 Workflows 흐름의 “내 테넌트의 특정 사용자” 인증 정책 유지와 로컬 실연동 검증 완료를 확인했습니다. 환경변수 로딩·Power Platform 엔드포인트 도달은 확인됐지만, OAuth가 없는 URL 단독 요청은 인증 경계에서 거절됐습니다. 실제 오류와 증거는 DECISIONS D032 최종 사용자 확인 및 앞선 진단 기록을 기준으로 합니다. 채널 게시 성공으로 표기하지 않습니다.

보안 정책을 낮춰 URL 호출을 허용하는 방식은 채택하지 않고 URL 단독 웹후크 방식의 검증을 종료합니다. OAuth(Entra ID) 인증·토큰 관리 및 1:1/그룹 채팅(Graph API)은 후속 범위로 보류합니다. 실전송을 재개하려면 별도 범위 승인과 인증 설계·검증이 필요합니다. 실제 사내 채널명·웹훅 URL·이메일·메시지 원문은 공개 문서에 기록하지 않습니다.
