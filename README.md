# AX WorkHub

Jira 업무를 근거와 함께 검토하고 주간 보고서·업무 안내 초안을 작성하는 Nuxt 3 기반 업무 허브입니다. AI·AX Technical PM/PO 관점의 문제 정의, 범위 결정, 검증과 구현 기록을 함께 제공합니다.

**[Live Demo](https://ax-workhub-tau.vercel.app)** · [시연 순서](docs/DEMO.md) · [검증 결과](docs/ACCEPTANCE.md)

공개 데모의 프로젝트·담당자·업무·완료 이력은 창작한 합성 Mock입니다. 실제 회사 데이터나 인증정보를 입력하지 마세요. 제품은 규칙 기반으로 동작하며 외부 LLM 전송·자동 메시지 발송·실제 DB 연결을 하지 않습니다.

| 대시보드 | 주간 보고서 |
| --- | --- |
| ![AX WorkHub 대시보드 화면](docs/images/ax-workhub-dashboard.png) | ![AX WorkHub 주간 보고서 화면](docs/images/ax-workhub-weekly-report.png) |

## 문제와 해결 방향

주간 보고를 위해 여러 업무 화면의 상태·담당자·기한을 다시 취합하면 작성 부담과 누락이 생길 수 있다는 가설에서 출발했습니다. 조회 결과를 프로젝트·담당자·직무별로 정리하고, 근거를 대조하며 보고서를 수정·복사하는 흐름을 제공합니다.

업무 사실을 보존해야 하는 날짜 처리·상태 매핑·중복 제거·집계는 결정적인 TypeScript 코드로 처리합니다. 보고서 작성 시간 절감률·실제 운영 ROI는 **미측정**이며 구현 검증과 구분합니다.

## 주요 기능

| 화면 | 확인할 수 있는 기능 |
| --- | --- |
| 대시보드·프로젝트 | 상태별 집계, 프로젝트 필터, 원본 상태·담당자·직무 |
| 주간 보고서 | 기한 기준 전주/금주 분류, 공통 월 TO, 근거·제외 사유, 편집·서식/텍스트/Markdown 복사 |
| 완료 업무 검토 | 합성 상태 전환 근거로 추가 후보 제안, 사용자 선택 반영, 중복 방지 |
| 리소스 | 담당자·직무별 업무 분포, 미지정·집중 업무, 근거 및 인수인계 점검 |
| AI 어시스턴트 | 규칙 기반 점검·현황·팔로업 초안, 기간·담당자/카테고리 분류, 수정·복사 |
| 설정 | 읽기 전용 처리 정책, 기본 프로젝트·말투·후보 표시, 담당자 집계 제외 |

Mock은 원본 23건·정규화 후 22건(HUB 13·WEB 3·LAB 6), 가상 담당자 7명과 미지정 이슈 3건으로 구성합니다. 집중 표시는 진행 중+예정 3건 이상을 점검하는 기준이며 생산성·가용 인력 판정이 아닙니다.

## 공개 문서 안내

| 문서 | 읽는 목적 |
| --- | --- |
| [PRD](docs/PRD.md) | 문제·대상·요구사항과 범위 |
| [DECISIONS](docs/DECISIONS.md) | 대안·선택 이유·변경 이력 |
| [METRICS](docs/METRICS.md) | KPI·비용·AI 평가 계획, 측정 결과와 한계 |
| [ROADMAP](docs/ROADMAP.md) | 단계·우선순위·구현 상태 |
| [ACCEPTANCE](docs/ACCEPTANCE.md) | 요구 추적과 개발 검증 결과 |
| [UAT_REPORT](docs/UAT_REPORT.md) | 사용자 검수·인수 기록 |
| [TECHNICAL_REVIEW](docs/TECHNICAL_REVIEW.md) | 기술 검토·위험·실험 근거 |
| [DEPLOYMENT](docs/DEPLOYMENT.md) | 공개 배포와 확인 근거 |
| [PUBLIC_RELEASE_REVIEW](docs/PUBLIC_RELEASE_REVIEW.md) | 공개 전 이력·민감정보 정리 범위와 제한 |

과거 문서의 계획·보류는 기록 시점의 상태입니다. 각 문서의 최신 후속 기록을 함께 확인하세요. AI 평가는 합성 데이터용 별도 CLI이며 제품 서비스의 LLM 연결과 구분합니다.

## 실행

Node.js 22.x와 npm을 사용합니다.

~~~powershell
npm ci
npm run dev:mock
~~~

표시된 로컬 주소(기본 http://127.0.0.1:3000)에서 실행합니다. /는 /dashboard로 이동합니다. Nuxt 3·TypeScript·Nuxt UI·Tailwind·Pinia·Nitro·Zod·Chart.js·markdown-it을 사용합니다.

데모에서는 전주 2026-12-14~20, 금주 2026-12-21~27로 보고서를 생성해 합성 완료 후보를 검토할 수 있습니다. 설정에서 가상 담당자를 집계 제외하고 리소스·보고서·어시스턴트의 변화를 확인하세요.

## 로컬 Jira 사용 범위

로컬 읽기 전용 연동은 공개 Mock과 분리되어 있습니다. 조직의 데이터 처리·접근 정책이 허용하는 환경에서만 사용하며 인증은 Atlassian OAuth로 진행합니다. 공개 Vercel·프로덕션에서는 실제 연결과 로컬 전용 경로를 차단합니다. 연결·조회 실패 시 Mock으로 대체하지 않습니다.

실제 사이트와 프로젝트는 Git 제외된 .env.local의 AX_JIRA_SITE·AX_JIRA_PROJECT에 설정합니다. .env.example은 빈 형식만 제공합니다. npm run dev는 이 파일을 서버 프로세스에서 읽으며 실제 값은 공개 런타임 설정·Git·로그에 넣지 않습니다. 새로 복제한 환경에서 설정이 없으면 로컬 조회를 차단합니다. 실제 Jira 완료 이력 추가 조회·연동은 보류 상태입니다.

자세한 경계는 [로컬 연동 설계](docs/JIRA_PRIVATE_INTEGRATION.md)를 따릅니다. 이 저장소에는 조직별 주소·프로젝트·명단을 등록하지 않습니다.

## 로컬 지식 MCP 체험

별도 enterprise-knowledge-mcp의 합성 지식을 `/knowledge-mcp`에서 검색·영향 분석·누락/차단 조회·근거 추적으로 확인할 수 있습니다. ax-workhub의 Git 제외된 .env.local에 `KNOWLEDGE_MCP_ENTRY`를 빌드된 server.js의 절대 경로로 설정하고 `npm run dev:mock`을 실행하세요. Jira 연결 없이 사용할 수 있습니다. .env.example은 빈 키만 제공합니다.

설정이 없거나 프로덕션·Vercel·CI이면 프로세스를 실행하지 않고 “공개 데모: 동일 스냅샷 미리보기”로 사전 생성된 대표 응답을 제공합니다. 경로·명령·URL을 사용자 입력으로 받지 않으며 4개 읽기 Tool·입출력 검증·동일 출처·시간 제한을 적용합니다. 상세 설정과 체험 순서는 [로컬 지식 MCP 가이드](docs/KNOWLEDGE_MCP.md)를 참고하세요. 릴리스 승인과 배포 결과는 [DEPLOYMENT PM-059](docs/DEPLOYMENT.md)을 따릅니다.

## 저장과 검증 한계

- 사용자가 저장한 TO 기본 양식과 일반 기본값은 브라우저에 유지합니다.
- 담당자 제외 설정은 버전·Mock/Jira 모드·선택 ID만 localStorage에 저장합니다. 이름·이슈 내용·인증정보는 추가 저장하지 않으며 ID를 익명 데이터라고 주장하지 않습니다. 설정에서 현재 모드의 제외 목록을 삭제할 수 있습니다.
- 이슈 조회 결과·보고서 편집·어시스턴트 초안은 영구 저장하지 않습니다. 로컬 연결 해제 시 조회 데이터와 초안을 정리합니다.
- 기한은 실제 완료일이 아니며 현재 담당자는 실제 완료 행위자를 뜻하지 않습니다. 완료 후보의 공개 근거는 합성 이력입니다.
- 자동 시험·사용자 인수·실제 운영 효과는 각각 구분합니다. 실제 회사 완료 이력의 완전성·장기 운영·시간 절감/ROI는 검증 성과로 주장하지 않습니다.

## 검증 명령

~~~powershell
npm run check
npm test
npm run build
~~~

브라우저 회귀 시험은 Playwright를 사용합니다. 실행 조건·결과·미검증 항목은 [ACCEPTANCE](docs/ACCEPTANCE.md)를 참고하세요.

- npm run test:layout — 375px·1440px 메뉴·키보드·가로 넘침
- npm run test:resource-settings — 리소스·기본 설정
- npm run test:assignee-scope — 담당자 제외와 세 화면 반영
- npm run test:assignee-storage — 모드별 저장·복원·삭제
- npm run test:resource-refresh — 합성 로컬 모드의 전체 재조회

합성 로컬 응답 시험은 실제 계정 조회를 대신하지 않습니다. 이력 재작성 이후 검증 결과는 공개 전 점검 문서에 기록하며, 과거 배포 문서의 커밋 ID는 재작성 전 참고 기록입니다.

이번 로컬 지식 MCP 변경의 개발 검증은 기존 131개와 신규 8개를 합친 139개 테스트·타입 검사·프로덕션 빌드 통과입니다. 375/1440px 실제 Tool 체험 및 기존 레이아웃 회귀도 확인했습니다. 상세 범위·경고·미검증 항목은 ACCEPTANCE AC-049를 따릅니다. 사용자 인수·커밋·push·Vercel 배포는 대기입니다.


### 지식 MCP 공개 미리보기 (PM-059)

`/knowledge-mcp`에서 대표 예시 5개를 한 번씩 눌러 검색·영향·누락/차단·근거를 체험합니다. 공개·서버 미설정 환경은 동일 합성 synthetic-v2.0(36노드·48관계)의 사전 생성 응답만 표시합니다. 임의 입력은 지원하지 않으며 프로세스·외부 호출이 없습니다. 설정된 로컬 개발 환경은 기존 SDK stdio를 사용합니다. 모드별 배지와 자세한 지원 입력·실행 방법은 [KNOWLEDGE_MCP](docs/KNOWLEDGE_MCP.md)를 따릅니다. 자동 검증 결과는 [AC-050](docs/ACCEPTANCE.md)에 기록합니다.

검증 명령: `npm run check`, `npm test`, `npm run build`, 로컬 빌드 서버 대상 `node scripts/check-knowledge-preview.mjs`.
