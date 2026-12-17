# AX WorkHub

> 12년차 프론트엔드 개발자가 **AI·AX Technical PM/PO** 관점으로 설계·구현한 사내 업무 허브 MVP입니다.
> 🔗 **공개 Mock 체험:** https://ax-workhub-tau.vercel.app

## 1. 문제 정의와 해결 방향 (AS-IS → TO-BE)

- **대상:** Jira를 사용하는 웹서비스팀 PM·PO·팀 리드
- **문제 (AS-IS):** 매주 주간 업무보고 시 여러 Jira 화면을 오가며 복사·붙여넣기하고, 팀원별 TO·담당자를 메신저로 취합하면서 작성 시간 소모와 지연 이슈 누락 위험이 발생합니다.
- **해결 (TO-BE):** 프로젝트별 업무 현황과 공통 월 TO 표, 전주/금주 보고서 초안을 한 화면에서 생성하고, **다우오피스 서식 복사·일반 텍스트·Markdown 복사**까지 한 흐름으로 끝냅니다.

## 2. PM 핵심 의사결정

- **규칙 기반 우선, 선택적 AI 경계 (Why Rules First):** 날짜 경계 계산(`Asia/Seoul`), 중복 제거, 담당자/상태 매핑처럼 **사실 보존이 필수인 영역은 TypeScript 규칙**으로 100% 결정론적으로 처리합니다. LLM은 향후 비정형 코멘트 요약에만 선택적으로 연결하도록 경계를 분리했습니다.
- **Human-in-the-loop 설계:** 생성된 보고서에서 **참조된 근거 업무 키와 제외 건수**를 바로 대조할 수 있고, 서식/내용을 직접 수정한 뒤 최종 복사합니다.
- **현실적인 보안·검증 범위:** 현재 공개 버전은 실제 회사 자료·Jira 인증·제품 LLM을 연결하지 않은 **고정 Mock MVP**이며, UAT(UAT-020·021) 및 Playwright 기반 `test:mvp` 통합 검증을 통과했습니다.

## 3. 30초 체험 가이드 (Vercel)

1. **대시보드·프로젝트:** 상단 메뉴에서 프로젝트별 업무 건수·상태 차트를 확인합니다. (`LAB`은 빈 결과 예외 케이스 예시입니다.)
2. **주간 보고서 → TO 기본 양식:** 행을 추가해 가상 데이터를 입력·저장합니다. (필수값 공백 차단 및 `localStorage` 보존)
3. **보고서 생성·복사:** 전주 `2026-12-07 ~ 12-13`, 금주 `2026-12-14 ~ 12-20` 선택 후 생성하면 **근거 업무 키**와 함께 초안이 만들어지며, 우측에서 `서식 복사 / 일반 텍스트 / Markdown 복사`를 바로 테스트할 수 있습니다.

## 4. 성과 및 검증 현황

- **구현·검증 완료:** 관리자 레이아웃(375·1440px 반응형), Mock API(Nitro+Zod), 공통 월 TO·다우오피스 서식 호환(UAT-020), Playwright 회귀/접근성 기초 검증(`test:mvp`)
- **성과 지표(Before/After):** 보고서 작성 시간 절감률·지연 이슈 누락 건수는 현재 **미측정** 상태이며, 합성 시나리오 5종 기반 비교 측정 계획이 [METRICS](docs/METRICS.md)에 정의되어 있습니다.

### 서비스 개요와 인수 검증 이력

공개 Mock 서비스: **https://ax-workhub-tau.vercel.app** · 배포·GitHub 연결 상태는 [DEPLOYMENT](docs/DEPLOYMENT.md)를 따릅니다.

Mock 업무를 대시보드·프로젝트 목록과 주간 보고서로 정리하는 업무 워크스페이스입니다. 공통 월 TO 표·전주/금주 본문·특이사항·비고를 검토하고 서식·일반 텍스트·Markdown으로 복사할 수 있습니다. Vercel 공개 Mock 배포를 완료했으며 실제 Jira·제품 LLM은 연결하지 않았습니다.

UAT-020은 통과·검수 완료·항목 승인·수정 요청 없음입니다. 4단계 통합 검증 결과와 한계는 [ACCEPTANCE](docs/ACCEPTANCE.md)의 PM-018 절, PM 직접 판단은 [UAT_REPORT](docs/UAT_REPORT.md)를 따릅니다. 3단계 최종 인수는 PM-020에서 승인됐으며 이전 보류 이력은 PM_LOG에 보존합니다.

UAT-021도 통과·검수 완료·4단계 인수 승인·수정 요청 없음으로 확인했습니다(PM-019). 이는 Mock MVP의 검수 결과이며 실제 Jira·운영 배포·보안 위험 해소 승인을 뜻하지 않습니다.

공개 Mock 배포는 UAT-022에서 통과·검수 완료·배포 인수 승인·수정 요청 없음으로 확인했습니다(PM-022). 실제 Jira·운영 데이터·미해결 보안 항목과 검증 범위는 구분해 유지합니다.

## 실행

Node 22.17.1 / npm 10.9.2에서 검증합니다. Nuxt 3·TypeScript·Nuxt UI·Tailwind·Pinia·Nitro·Zod·Chart.js·markdown-it을 사용합니다.

```powershell
cd C:\ATPM\ax-workhub
npm ci
npm run dev
```

기본 주소는 http://127.0.0.1:3000 이며 /는 /dashboard로 이동합니다. 포트가 사용 중이면 실행 로그의 주소를 확인하세요. 현재는 .env·Jira 계정·API Key 없이 동작하며 업무 데이터와 기준 시각은 고정 Mock입니다.

## 사용 순서

1. **대시보드·프로젝트:** 프로젝트를 선택해 업무 건수·상태·담당자와 목록을 확인합니다. 두 화면의 프로젝트 선택은 유지됩니다. LAB은 빈 결과 예시입니다.
2. **주간 보고서 → 반복 사용할 TO 기본 양식:** 제목과 각 행의 구분·직무/등급/역할·업무 내용·TO를 모두 채우고 저장합니다. 공백만 있는 값은 사용할 수 없습니다. TO는 비음수·소수 둘째 자리까지이며 0은 직접 입력합니다. 실제 회사 자료·인증정보는 사용하지 않습니다.
3. **기간·프로젝트 선택 → 생성:** 전주·금주 시작/종료일을 설정합니다. 전주 종료일은 금주 시작일보다 빨라야 합니다. 보고서 프로젝트 선택은 목록 필터와 별개이며 선택하지 않으면 전체입니다.
4. **검토·수정:** 생성 근거의 업무 키·제외 수를 확인합니다. 공통 TO는 상단에 한 번 표시되며 기준 월은 업무 조회 기간과 별개입니다. 본문은 Markdown 편집에서, TO와 하단 특이사항·비고는 별도 입력란에서 수정합니다. 복사할 때 세 영역을 합칩니다.
5. **복사·붙여넣기:** ‘서식 복사’를 다우오피스 업무보고의 새 초안에 붙여넣고 표·제목·줄바꿈을 확인합니다. ‘일반 텍스트 복사’는 병합·강조 없이 내용을 전달합니다. ‘Markdown 복사’는 TO를 평면 표로 포함합니다. 빈 비고는 ‘없음’으로 표시합니다.
6. **오류·재생성:** 서식 복사 실패 시 일반 텍스트로 대체하고, 전체 복사가 실패하면 선택된 전체 출력에서 직접 복사합니다. 필수값 누락 시 저장·생성 또는 복사가 제한됩니다. 수정한 초안의 재생성은 확인창을 거치며 취소·생성 실패 시 유지됩니다. 생성 성공 시 표는 기본 양식에서 다시 만들고 비고는 비우며 선택 월은 유지합니다.

### 저장과 데이터 기준

- 기본 양식만 이 브라우저 localStorage에 저장합니다. 과거 양식의 빈칸은 입력을 보존해 읽고 보완을 요구합니다. 사용자·탭·기기 동기화나 월별 이력 저장은 없습니다.
- 보고서 본문·TO 수정·기준 월·비고는 화면 이동 시 유지되고 새로고침하면 사라집니다. 보고서 표를 수정해도 저장한 기본 양식과 원본 업무는 바뀌지 않습니다.
- 기간은 한국 시간의 updatedAt 기준입니다. 과거 상태·실제 완료일·주간 계획을 복원하지 않으며 ‘완료담당’은 현재 이슈 담당자입니다. 미지정과 알 수 없는 상태를 추정하지 않습니다.

재현용 예시: 전주 2026-12-07~13, 금주 2026-12-14~20, 전체 프로젝트를 선택하면 전주 WEB-1과 금주 나머지 5개 업무가 생성됩니다. WEB만 선택하면 전주 WEB-1, 금주 WEB-2·WEB-3입니다. 기본 양식에는 가상 데이터를 입력하세요.

## 통합 검증 재현

```powershell
npm run typecheck
$env:AX_BUILD_DIR = '.cache/nuxt-build'
npm run build
$env:HOST = '127.0.0.1'
$env:PORT = '3010'
node .output/server/index.mjs
```

별도 터미널에서 실행합니다. AX_BUILD_DIR는 개발 서버와 빌드 생성 파일 충돌을 피합니다.

```powershell
npx playwright install chromium
$env:LAYOUT_BASE_URL = 'http://127.0.0.1:3010'
npm run test:mvp
```

test:mvp는 규칙 단위 검사 → 기존 메뉴/업무/보고서/TO 회귀 → 전체 화면 흐름 및 접근성 기초 구조 검사를 순차 실행합니다. 375·1440px Chromium을 사용하며 실행 결과는 [mvp-results.json](docs/evidence/mvp-results.json), 스크린샷은 test-results에 저장합니다. 이 명령은 PM 검수 선택을 변경하지 않습니다.

개별 검사: `npm test`, `npm run test:layout`, `npm run test:issues`, `npm run test:reports`, `npm run test:to`. 과거 TR-002 측정은 `node docs/evidence/measure-uat.mjs`이며 운영 성능 측정과 다릅니다. 상세 자동 결과를 이 문서에 반복 저장하지 않습니다.

## 알려진 한계

- 검증 환경은 로컬 Mock·Chromium입니다. Safari·Firefox·실기기·스크린리더·전체 접근성 표준 준수는 미검증입니다.
- 다우오피스 붙여넣기는 UAT-020의 PM 체크로 통과했으며 자동 통합 검사는 브라우저 클립보드까지입니다. 환경별 편집기 필터링 결과는 직접 확인해야 합니다.
- 클립보드 API는 HTTPS 또는 localhost 등 보안 컨텍스트와 브라우저 권한이 필요합니다. 저장 공간 차단·삭제 시 기본 양식 저장/복원이 제한됩니다.
- npm 감사의 기존 취약점과 Zod 빌드 주석 경고는 남아 있습니다. 최신 감사·보안 리스크는 [TECHNICAL_REVIEW](docs/TECHNICAL_REVIEW.md), 검증 범위는 ACCEPTANCE를 따릅니다. 보안 전체 합격·운영 준비 완료를 의미하지 않습니다.
- 실제 Jira·인증·제품 LLM·대량 운영 부하·시간 절감·ROI는 검증하거나 측정하지 않았습니다. 공개 Mock 배포와 Git 자동 배포는 검증했으며 실제 공개 환경의 PM 확인은 UAT-022에 기록합니다.

## 프로젝트 문서

| 목적 | 기준 문서 |
| --- | --- |
| 직접 검수 절차·PM 체크 | [UAT_REPORT](docs/UAT_REPORT.md) |
| 요구 추적·인수 기준·자동 결과 | [ACCEPTANCE](docs/ACCEPTANCE.md) |
| 요구·단계·우선순위 | [PRD](docs/PRD.md), [ROADMAP](docs/ROADMAP.md) |
| 판단·승인 이력과 D001~D015 | [PM_LOG](docs/PM_LOG.md), [DECISIONS](docs/DECISIONS.md) |
| 구조·기술 문제·리스크 | [ARCHITECTURE](docs/ARCHITECTURE.md), [TECHNICAL_REVIEW](docs/TECHNICAL_REVIEW.md) |
| KPI·ROI·AI 평가 | [METRICS](docs/METRICS.md) |
| 공개 URL 준비 | [DEPLOYMENT](docs/DEPLOYMENT.md) |

작업 원칙은 [AGENTS.md](AGENTS.md)를 따릅니다. BACKLOG·RISK_REGISTER·AI_EVALUATION은 기준 문서로 통합한 링크 안내이며 사용자 체크와 기존 설계 기록은 보존합니다.


## LOCAL 비공개 로컬 연동

기존 공개 사이트는 Mock을 유지합니다. 개인 PC에서 다음 명령을 실행한 뒤 http://127.0.0.1:3100/private-jira 에 접속하세요.

```powershell
npm run dev:jira
```

‘Atlassian 계정으로 연결’을 눌러 LOCAL 사이트 접근에 동의한 뒤 ‘20개 표본 조회’로 확인합니다. ‘전체 조회’를 완료해야 규칙 보고서 생성이 가능합니다. 전체 조회는 최대 5,000개이며 상한 초과·부분 실패는 완료로 처리하지 않습니다. 복사한 업무는 클립보드에 남습니다. 작업 후 ‘연결 해제 · 데이터 지우기’를 누르세요.

localhost 별칭 대신 127.0.0.1을 사용하고 외부 인터페이스로 노출하지 마세요. 조직의 OAuth callback/도메인 설정 때문에 인증이 거부되면 로컬 callback 허용 여부를 확인합니다. API 키를 채팅·소스·브라우저 저장소에 입력하지 않습니다. 서버 재시작·30분 만료 후에는 다시 연결합니다. 개발 중 서버 코드 변경으로 연결이 초기화될 수 있습니다.

검증 명령은 npm test, npm run typecheck, npm run build이며 로컬 서버 실행 후 npm run test:jira로 합성 UI·접근 차단을 확인합니다. 현재 결과·미검증은 [ACCEPTANCE](docs/ACCEPTANCE.md)의 AC-029를 따릅니다. 사용자 동의 이후 실제 앱 연결은 직접 검수 항목입니다.
