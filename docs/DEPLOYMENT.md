# Vercel 공개 배포

## 현재 상태

- Production URL: https://ax-workhub-tau.vercel.app
- Vercel 프로젝트: [howsiwoo/ax-workhub](https://vercel.com/howsiwoo/ax-workhub)
- 최초 배포: 2026-12-17, 상태 Ready. 배포 ID: dpl_HZ4fvQFZ8cUyWsZ5vPycTeRapQZf.
- 공개 주소의 루트 → /dashboard 이동, 주요 화면과 API의 로그인 없는 접근을 확인했습니다. 브라우저 검사 상세는 [배포 검증 근거](evidence/deployment-results.json)를 따릅니다.
- GitHub: [howsiwoo1989/ax-workhub](https://github.com/howsiwoo1989/ax-workhub), Private. main push·Vercel Git 연결 및 자동 Production 배포 Ready 확인 완료. 자동 배포 검증 커밋은 8203e94이며 배포 ID는 dpl_A2ic6Fu3S72gZhnHuHQhQEVJtTzz 입니다.
- 기존 1~4단계 인수 승인은 유지합니다. 공개 배포도 UAT-022에서 통과·검수 완료·공개 배포 인수 승인·수정 요청 없음으로 확인했습니다(PM-022).

## 적용한 설정

| 항목 | 설정 |
| --- | --- |
| Framework | Nuxt SSR·Nitro 서버 API, nuxt build 사용 |
| Node.js | package.json과 lockfile에 22.x 지정 |
| Root Directory | 프로젝트 루트 ./ |
| Install / Build | Nuxt 자동 감지, npm lockfile·npm run build |
| 환경변수 | Mock 서비스는 Jira·OpenAI 키 불필요 |
| 소스 업로드 제외 | .vercelignore에서 .env·캐시·생성물·내부 문서·테스트·스크립트 제외 |
| Git 제외 | .gitignore에서 .vercel/·.env*·캐시·빌드·검증 결과 제외 |

Vercel의 Nuxt 지원을 사용하므로 임의의 정적 Output Directory나 SPA fallback rewrite를 추가하지 않았습니다. 서버 API가 필요하므로 nuxt generate로 바꾸지 않습니다. 플랫폼 연결 정보와 로그인 파일·토큰은 Git에 저장하지 않습니다. 현재 로컬 .env.local은 CLI가 만든 인증 관련 파일이며 출력·업로드하지 않습니다.

## 재배포

### 승인 후 배포 운영 원칙 — PM-025

사용자 검수·인수 승인이 확인되면 승인된 변경과 관련 문서에 한해 원격 변경 확인·동기화 → 최종 검사 → 커밋 → main push → Vercel Git 자동 배포 → Ready·해당 커밋 및 공개 URL 동작 확인 → 근거 기록까지 별도 재승인 없이 진행합니다. git pull 자체가 배포를 시작하는 것은 아닙니다. 작업 트리에 사용자 변경이 있으면 보존하고 원격 이력과 충돌을 확인합니다. 원격과 동일하면 불필요한 pull은 생략합니다. 미승인 기능은 배포 범위에 넣지 않습니다.

배포 실패·원격 충돌은 해결 상태와 근거를 보고하고 완료로 기록하지 않습니다. 배포 후 근거만 갱신하는 후속 커밋도 자동 배포를 시작할 수 있으므로 마지막 커밋의 Ready 및 공개 동작을 확인합니다. 공개 환경 PM 직접 인수와 Codex 배포 검증은 별개로 기록합니다.

현재는 인증된 Vercel CLI로 소스를 업로드해 Production을 배포했습니다.

```powershell
cd C:\ATPM\ax-workhub
npx vercel login
npx vercel link --project ax-workhub --scope howsiwoo
npx vercel deploy --prod --scope howsiwoo
```

이미 인증·연결된 경우 login과 link를 반복하지 않아도 됩니다. 평소에는 main 브랜치에 push하면 Vercel Git 연결이 새 배포를 시작합니다. GitHub 저장소는 Private이고 위 Production URL은 로그인 없이 공개 접근됩니다. 로컬 Git 초기화만으로 원격 push나 자동 배포 완료를 판단하지 않습니다.

Vercel 어댑터의 로컬 빌드 확인:

```powershell
$env:AX_BUILD_DIR = '.cache/nuxt-vercel'
$env:NITRO_PRESET = 'vercel'
npm run build
```

일반 로컬 서버 빌드로 돌아갈 때는 해당 터미널의 NITRO_PRESET을 해제합니다. 실제 검증 실행에 사용한 Vercel CLI는 69.4.0입니다. CLI의 캐시는 프로젝트 의존성에 추가하지 않았습니다.

## 공개 주소 검증

```powershell
$env:DEPLOYMENT_BASE_URL = 'https://ax-workhub-tau.vercel.app'
npm run test:deployment
```

검사는 인증 상태를 공유하지 않는 Chromium 컨텍스트로 375·1440px 화면, 주요 페이지/API, 보고서 생성·서식 클립보드·기본 양식 저장/보고서 소멸·원본 불변을 확인합니다. 다우오피스 실제 편집기나 실기기 검사·전체 보안 인증은 아닙니다.

- 실제 휴대전화·시크릿 창에서 Production URL을 확인합니다. 방문자에게 제공할 주소는 위 Production 도메인입니다.
- 개별 배포 URL은 Vercel 인증 보호 대상일 수 있습니다. Production 도메인의 공개 접근은 별도로 확인했으며 Preview 보호를 일괄 해제하지 않았습니다.
- 미해결 의존성 감사 16건과 기존 경고는 TECHNICAL_REVIEW에 남아 있습니다. 실제 공격 가능성을 해결한 배포나 운영 보안 승인으로 확대하지 않습니다.
- 실제 Jira·회사 자료·계정·API Key는 이 공개 Mock 환경에 등록하지 않았습니다. 향후 실연동은 접근 권한과 환경 분리를 먼저 설계합니다.
- 브라우저 양식은 배포 도메인별 localStorage에 저장됩니다. localhost에서 저장한 양식은 공개 도메인에 자동 복사되지 않습니다.

## PM 확인

### Git 자동 배포 초기 연결 확인

최초 Git 연결 후 push에서 Vercel이 커밋 작성자의 GitHub 계정을 찾지 못해 배포가 Blocked 상태가 됐습니다. 기존 Production은 정상 유지됐습니다. 이 저장소의 로컬 Git 작성자 이메일을 인증한 GitHub 계정의 noreply 형식으로 맞췄으며 전역 Git 설정과 기존 이력은 변경하지 않았습니다. 이후 커밋 8203e94의 GitHub 작성자 연결과 자동 배포 Ready·동일 Production 도메인 할당을 확인했습니다. 이전 Blocked 배포는 실패 이력으로 남기고 삭제하지 않았습니다.

실제 기기·브라우저·날짜·결과 및 배포 인수는 [UAT_REPORT](UAT_REPORT.md)의 UAT-022에 기록합니다. Codex 브라우저 결과와 사용자 직접 검수를 분리합니다.

## 공식 참고

- [Nuxt on Vercel](https://vercel.com/docs/frameworks/full-stack/nuxt)
- [Node.js 버전과 engines 설정](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)
- [Vercel CLI 배포](https://vercel.com/docs/cli/deploying-from-cli)
- [Git 배포 연결](https://vercel.com/docs/git)

## PM-025 — 승인된 Mock 어시스턴트 배포 결과

- 기능 커밋: ad2749f5c375cb82d6bf660e47097367b43f473f. main push 완료.
- push 후 해당 커밋의 자동 배포와 GitHub 체크가 생성되지 않았습니다. 저장소·운영 브랜치 연결은 유지됐고 같은 저장소 재연결은 already connected로 응답했습니다. 자동 시작 누락의 원인은 미확인입니다. Git 연동 자동 배포 복구 완료로 기록하지 않습니다.
- 승인된 작업을 배포하기 위해 Vercel API에 Git 원본(repoId·main·정확한 커밋 SHA)을 지정해 Production 배포를 시작했습니다. 로컬 미커밋 자료를 업로드하지 않았습니다. 배포 dpl_2BQ6zDRdcTHSu8XynJmL9tyn3m5k / https://ax-workhub-7lfojia7j-howsiwoo.vercel.app 의 Ready·기능 커밋 일치·https://ax-workhub-tau.vercel.app 별칭 할당을 확인했습니다. API 기록 source는 cli입니다.
- 공개 URL에서 기존 배포 회귀 검사와 어시스턴트 검사 모두 375px·1440px 통과했습니다. 기존 배포 검사 원본은 보존하고 이번 결과를 [별도 근거](evidence/deployment-pm025-results.json)에 기록했습니다. 어시스턴트는 생성·수정·확정 해제·복사 실패·빈 결과·전체 전환·API 오류 시 초안 보존을 확인했습니다.
- 위 결과는 Codex의 Chromium 자동 검증입니다. UAT-023의 PM 인수와 구분하며 이번 공개 배포에 대한 PM 직접 실기기 검수를 새로 수행한 것으로 기록하지 않습니다.
- 이후 승인 후 배포도 push 자동 시작 여부를 확인합니다. 시작되지 않으면 승인 커밋의 Git 원본 배포로 작업을 완료하고 자동 시작 문제를 보고합니다. 배포 근거 후속 커밋도 Ready·공개 동작을 확인하며 해당 최종 SHA·배포 ID는 작업 완료 보고에서 제공합니다.

### PM-025 후속 Git 자동 배포 확인

첫 기능 push의 시작 누락 원인은 미확인으로 보존합니다. 이후 근거 문서 커밋 300eebcbd1c69e60ee5f7972ca8fa4280ed1e317은 별도 배포 API 호출 없이 main push로 자동 배포됐습니다. Vercel source=git, dpl_Asu26mAmUvHcwUMvasssB9TKBHuZ, https://ax-workhub-47tkn8995-howsiwoo.vercel.app 의 Ready·커밋 일치·공개 도메인 별칭을 확인했습니다. 따라서 앞 절의 자동 시작 미확인은 첫 시도 상태이며 후속 push의 Git 자동 배포는 확인됐습니다. 기능 코드 변경 없이 배포 근거 문서만 추가된 버전입니다. 이 확인 기록의 마지막 push도 배포 Ready와 공개 동작 확인 후 작업 완료 보고에 최종 SHA를 제공합니다.


## PM-031 — 인수 승인된 로컬 LOCAL 코드 반영·공개 Mock 검증

- 사용자 채팅 ‘검수 완료’와 UAT-024 체크·최종 인수 완료를 확인했습니다. 실제 데이터 기능은 로컬 전용이며 공개 Jira 연동 승인이 아닙니다.
- 원격 fetch 후 HEAD와 origin/main의 차이 0/0을 확인했습니다. 승인 범위 27개 파일만 커밋하고 main으로 fast-forward 후 push했습니다. docs/INTERVIEW.md는 기존 정책대로 추적하지 않습니다. 사용자 UAT 체크와 메모를 보존했습니다.
- 기능 커밋: 0fbc240d00a2a6ed2b554708fbfc338d2ca6c3a6. Vercel API의 source=git, gitSource.ref=main, gitSource.sha 일치를 확인했습니다.
- 자동 Production 배포: dpl_FdMuJVpcXwbQf6X9nBsMEUyfCL2D / https://ax-workhub-5qzgpdkxv-howsiwoo.vercel.app / Ready. 공개 도메인 https://ax-workhub-tau.vercel.app 이 같은 배포를 가리킴을 확인했습니다. 별도 배포 생성 API나 소스 업로드는 하지 않았습니다.
- 최종 타입 검사·단위 41건·Vercel preset 프로덕션 빌드 통과. 기존 Zod Rollup 주석 경고와 의존성 감사 16건은 유지됩니다.
- 공개 도메인의 기존 배포 회귀가 Chromium 375/1440px에서 통과했습니다. [자동 결과](evidence/deployment-pm031-results.json)는 기존 증거를 덮어쓰지 않고 별도로 기록했습니다.
- 공개 도메인의 /private-jira와 /api/private-jira/status·connect·issues·callback·disconnect 총 6개 경로는 모두 404였습니다. 실제 Jira 데이터·토큰을 공개 환경에 등록하지 않았습니다.
- 이 결과는 Codex의 배포 검증이며 사용자의 로컬 인수와 구분합니다. 이 근거 문서의 후속 push도 Git 자동 배포 Ready·공개 도메인·비공개 경로 차단을 확인하고 최종 SHA는 완료 보고에 제공합니다.

## PM-039 — 승인된 기한 보고서·로컬 Jira 분리 배포

- 승인 근거: 사용자의 “해당부분도 수정완료되면 배포해줘”. 기간별 반복 집계 문구를 숨기고 기존 공통 설명/진단을 유지한 현재 구현 범위의 배포 요청입니다. UAT-026~028의 사용자 승인과 UAT-029의 미작성 체크는 구분해 보존합니다.
- 원격 동기화: fetch 시 HEAD/origin/main 차이 0/0. 기능 커밋 f5b60900a6e29552c05ba8087a8454a9ebf6ece7을 main에 push했습니다. 승인된 코드·관련 문서/합성 근거 58개 파일만 포함했고 로컬 캐시·인증 파일·개인 INTERVIEW 문서는 제외했습니다.
- 사전 검증: 단위 57개, 타입 검사, Node 프로덕션 및 Vercel preset 빌드, test:mvp 전체 흐름, 375px/1440px의 test:due 3종 복사 통과. 기존 Zod 주석 경고는 유지합니다.
- 자동 배포: GitHub의 Vercel 체크가 같은 기능 SHA에서 pending(Vercel is deploying your app) → success(Deployment has completed)로 바뀌었습니다. [Vercel 배포 체크](https://vercel.com/howsiwoo/ax-workhub/DqQStRMC9LRZQ8HguHZ7jcAPmPKu), [체크 근거](evidence/git-deployment-pm039-results.json). 이 환경의 Vercel CLI는 미로그인이라 인증된 GitHub API가 제공하는 Vercel 체크와 공개 동작으로 완료를 검증했습니다.
- 공개 주소: https://ax-workhub-tau.vercel.app. source=mock, 22건, 기한 기준 보고서·기간별 반복 문구 숨김·프로젝트명 숨김·기한 미지정 숨김과 공통 설명 유지를 실제 API로 확인했습니다. /private-jira 및 status/connect/issues/callback/disconnect 6개 전용 경로 모두 404입니다. [공개 확인 근거](evidence/public-pm039-results.json).
- 브라우저: 공개 도메인에서 Chromium 375px/1440px의 주요 화면/API·보고서 생성·서식 복사·기본 양식 저장/새로고침·원본 불변 검사가 통과했습니다. 기존 배포 근거를 보존하고 [이번 결과](evidence/deployment-pm039-results.json)를 별도로 기록했습니다.
- 범위: 공개 배포 데이터는 가상 Mock입니다. 실제 Jira 토큰/내용은 공개 환경에 등록하거나 업로드하지 않았습니다. Codex 자동 검증과 사용자 실기기 검수·실제 편집기 호환·운영 성과를 구분합니다.

이 근거 문서의 후속 push도 Git 자동 배포 완료·공개 Mock/전용 경로 차단을 확인합니다. 기능 코드는 변경하지 않으며 최종 문서 커밋 SHA·Vercel 체크는 작업 완료 보고에서 제공합니다.

## PM-040 — Google Workspace UI 배포 (2026-12-19)

- 승인: 사용자 “커밋 배포 진행해줘”. UI 변경과 관련 문서·검증 근거만 포함했으며 INTERVIEW 문서는 기존 정책대로 로컬에 보존합니다. 원격 fetch 결과 차이는 0/0이었습니다.
- 기능 커밋: d775c2f710ab5f3be8cceb0618d5f52686a9a2a8. main push 후 동일 SHA의 Vercel 체크가 pending에서 success(Deployment has completed)로 전환됐습니다. [배포 체크](https://vercel.com/howsiwoo/ax-workhub/5jXpkitdenkwtuYGZj54bAC5MYUX), [커밋 배포 근거](evidence/git-deployment-pm040-results.json).
- 사전 검증: 타입 검사·단위 57개·Vercel preset 빌드 통과. 구현 시 수행한 Node 서버 빌드·전체 MVP 회귀 결과는 ACCEPTANCE PM-040을 따릅니다. 기존 Zod PURE 주석 경고는 유지합니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. 375px·1440px에서 배경 #F8F9FA·Primary #1A73E8·사이드바 240px·상단바 56px·카드 모서리 8px·가로 넘침 없음을 실제 계산된 스타일로 확인했습니다. 업무 22건과 차트 로딩 완료, 로컬 Jira 전용 6개 경로의 404도 확인했습니다. [공개 UI 근거](evidence/public-pm040-results.json).
- 공개 기능 회귀: 주요 화면/API·보고서 생성·서식 복사·기본 양식 저장·새로고침·원본 불변이 Chromium 375px·1440px에서 통과했습니다. 과거 결과를 보존하고 [이번 배포 결과](evidence/deployment-pm040-results.json)를 별도로 기록합니다.
- Codex 자동 검증이며 사용자 실기기 검사·실제 회사 데이터 검증을 대신하지 않습니다. 공개 데이터는 합성 Mock입니다. 이번 근거 문서 후속 push도 배포 완료와 공개 동작을 확인하며 최종 커밋은 완료 보고에서 제공합니다.

## PM-041 — 합성 코멘트 AI 평가 준비 배포 (2026-12-19)

- 승인: 사용자 “먼저 커밋 및 배포 해준 이후에 실제 LLM 판단 진행할게”. 평가 준비 코드·합성 기준선·합격선 및 관련 문서 14개 파일을 포함했습니다. 실제 모델 호출·API Key 등록·유료 지출·제품 AI 요약 도입은 수행하지 않았습니다. 사용자 UAT-030의 체크는 보존하고 직접 검수를 대신 입력하지 않았습니다.
- 커밋: 627ccf1cd709618f718cd396c3e0279d25fd4651. 원격 fetch 시 차이 0/0을 확인하고 main push했습니다. 같은 SHA의 Vercel 체크가 pending에서 success(Deployment has completed)로 전환됐습니다. [Vercel 체크](https://vercel.com/howsiwoo/ax-workhub/4kN6qFZX4ueURt59bYdUKgYniE72), [배포 근거](evidence/git-deployment-pm041-results.json).
- 사전 검증: 타입 검사·테스트 70개·Vercel preset 프로덕션 빌드 통과. 합성 20건의 기준선 재생성도 BASELINE_ONLY·리뷰 0건으로 정상 완료했습니다. 기존 Zod PURE 주석 경고는 유지됩니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. 기존 Google Workspace UI의 색상·240px 사이드바·56px 상단바·8px 카드·가로 넘침 없음과 Mock 22건·차트 로딩 완료를 375px·1440px에서 확인했습니다. 로컬 Jira 전용 6개 경로는 모두 404입니다. [공개 확인](evidence/public-pm041-results.json).
- 기능 회귀: 주요 화면/API·보고서 생성·서식 복사·기본 양식 저장·새로고침·원본 불변이 Chromium 375px·1440px에서 통과했습니다. 과거 실행 결과를 보존하고 [이번 배포 결과](evidence/deployment-pm041-results.json)를 별도로 기록했습니다.
- 범위: 평가 실행 도구는 저장소에서 사용하는 오프라인 CLI이며 새 공개 AI 요약 화면·엔드포인트는 추가하지 않았습니다. 실제 LLM 품질·비용·시간 절감·Go/No-Go 판단은 후속 단계입니다. Codex 배포 회귀를 사용자 실기기 검사·실제 AI 평가로 확대하지 않습니다.
- 이 근거 기록의 후속 push도 배포 완료와 공개 동작을 확인하며 마지막 커밋 SHA와 배포 체크는 완료 보고에 제공합니다.

## PM-047 — 평가 CLI·실험 근거·서비스 LLM 미연결 결정 배포

- 승인: 사용자 “커밋 푸시까지 진행 해줘”. PM-042~046에서 구현·보고한 오프라인 평가 CLI·프롬프트 v1~v3·합성 실행/검수 근거·D023의 서비스 규칙 기반 유지 결정과 관련 문서 32개 파일을 포함했습니다. 품질 Hold·사용자 미입력 항목은 유지하고 외부 LLM의 제품 연결이나 새 유료 호출은 추가하지 않았습니다.
- 비밀값/범위: 커밋 전 작업 파일·Git 인덱스의 실제 키/일반 키 패턴 검사를 통과했습니다. .env.local·API 키·.cache 예산 원장·캐시·개인 INTERVIEW 문서는 제외했습니다. 환경 예제는 빈 값이고 Nuxt의 미사용 OpenAI 키 설정은 제거됐습니다.
- 동기화·커밋: fetch 시 HEAD/origin/main 차이 0/0. 기능 커밋 abaee64cec287dbb3f1933bed34340e230f389ae를 main으로 push했습니다. 동일 SHA의 Vercel 체크가 pending에서 success(Deployment has completed)로 전환됐습니다. [Vercel 배포 체크](https://vercel.com/howsiwoo/ax-workhub/G9aerfyJS7Vqp2rhHVcDw5LJiGsG), [체크 근거](evidence/git-deployment-pm047-results.json).
- 사전 검증: npm run check·npm test 86개·Vercel preset 프로덕션 빌드 통과. 기존 Zod PURE 주석 경고는 유지됩니다. 실제 평가 원장은 기존 189회이고 새 유료 평가를 하지 않았습니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. Chromium 375px·1440px에서 주요 화면/API·보고서 생성·서식 복사·기본 양식 저장·새로고침·원본 불변 검사를 통과했습니다. 기존 근거는 보존하고 [이번 배포 결과](evidence/deployment-pm047-results.json)를 별도로 기록합니다.
- 어시스턴트: 공개 375px·1440px에서 규칙 기반 Mock 표시·초안 생성·수정·화면 내 확정 해제·복사 실패·빈 결과·복구·API 오류 시 초안 보존이 통과했습니다. 실제 생성 중 브라우저의 외부 LLM 제공자 요청은 0회였으며 [규칙 기반 확인](evidence/assistant-policy-pm047-results.json)을 기록했습니다. 서버 경계는 기존 소스 회귀/빌드 검사와 함께 판단하며 브라우저 관찰만으로 서버 전체 통신을 판정하지 않습니다.
- 공개 경계: Mock 22건·기존 Google Workspace 스타일·가로 넘침 없음·차트 로딩 완료·로컬 Jira 전용 6개 경로의 404를 확인했습니다. [공개 확인](evidence/public-pm047-results.json).
- 제한: Codex 자동 배포 검증이며 사용자 실기기 인수·실제 사내 데이터 처리·LLM 품질 Go·운영 ROI를 뜻하지 않습니다. 마지막 근거 문서 push도 배포 완료와 공개 동작을 확인하고 최종 SHA는 완료 보고에 제공합니다.

## PM-048 — 샘플 TO·블루 차트·최신 문서 배포 (2026-12-19)

- 승인: 사용자 “배포 진행해줘”. 현재 변경의 릴리스 승인으로 확인하며 직접 UAT 수행을 소급하지 않습니다. fetch 결과 HEAD/origin/main 차이 0/0. 승인한 코드·문서만 커밋했으며 개인 INTERVIEW·인증정보·로컬 원장·캐시는 제외했습니다.
- 기능 커밋: 2ba660dacafb4f87859e36a119c7c7037677fd1b. main push 후 같은 SHA의 Vercel 체크가 pending → success(Deployment has completed)로 전환됐습니다. [배포 체크](https://vercel.com/howsiwoo/ax-workhub/G5JJu7VWWXhx7vBqEfbosUXCmcMG), [Git 배포 근거](evidence/git-deployment-pm048-results.json).
- 최종 타입 검사·단위 86/86·Vercel preset 프로덕션 빌드 통과. 기존 Zod Rollup 주석 경고는 유지합니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. 인증 없는 Chromium 375px·1440px에서 샘플 TO의 키보드 실행·생성 활성·보고서 생성·자동 저장 없음·기존 입력 보호·차트와 범례 토큰 일치·가로 넘침 없음·페이지 오류 0건을 확인했습니다. 공개 모드는 Mock이며 로컬 Jira 전용 6개 경로 모두 404입니다. [공개 기능 근거](evidence/public-pm048-results.json).
- 기존 주요 화면/API·보고서 근거·서식 클립보드·기본 양식 명시 저장/새로고침·원본 불변도 두 화면 크기에서 통과했습니다. [배포 회귀 근거](evidence/deployment-pm048-results.json).
- 초기 검사 시도는 SSR 버튼의 hydration 준비 전 키 입력과 프로덕션 CSS hex 소문자 변환에 따른 검사 실패였습니다. networkidle 대기·색상 대소문자 정규화로 검사 코드를 보정한 뒤 통과했으며 제품 코드는 추가 변경하지 않았습니다. [초기 시도](evidence/public-pm048-initial-attempt.json), [색상 검사 시도](evidence/public-pm048-color-attempt.json)를 보존합니다.
- Codex 공개 자동 검증이며 실기기·스크린리더·실제 Jira·운영 ROI 검수는 아닙니다. 외부 LLM 호출·실제 데이터 전송 없이 규칙 기반을 유지합니다. 과거 인수/검증 대기 문구는 당시 상태이며 이번 배포 승인은 PM_LOG 후속 기록을 따릅니다. 근거 문서 후속 push도 동일 SHA의 Vercel 완료·공개 동작을 확인하며 최종 SHA는 완료 보고에 제공합니다.


## PM-049 — 최신 Jira 조회 보고서·근거 검토·어시스턴트 개선 배포 (2026-12-21)

- 승인: 사용자 ‘해당 부분 수정 후 커밋, 배포 진행해줘’. 이번 대화의 어시스턴트 주간/전체 기간·담당자/카테고리 팔로업·보고서 제외 근거/원본 상태·최신 전체 조회 후 생성을 릴리스했습니다. 사용자 직접 UAT 수행이나 실제 Jira 운영 검증으로 확대하지 않습니다.
- 동기화·범위: fetch 후 HEAD/origin/main 0/0, 승인된 코드·문서·합성 근거 27개 파일을 커밋했습니다. 개인 INTERVIEW·.env/인증정보·캐시·기존 PM-032 stash는 제외했습니다. 인덱스의 인증정보 패턴 검사와 git diff --check 통과입니다.
- 기능 커밋: 5eeb7d765355df0dbd57ed4ab60930365055e60f. main push 후 같은 SHA의 Vercel GitHub 체크가 pending → success(Deployment has completed)로 전환됐습니다. 별도 배포 생성/CLI 소스 업로드 없이 기존 Git 자동 배포를 사용했습니다. [배포 체크](https://vercel.com/howsiwoo/ax-workhub/6HYqz2Lpd3pV683K5mPqhmxB8AaR), [Git 근거](evidence/git-deployment-pm049-results.json).
- 사전 검증: npm run check·npm test 98/98·Vercel preset 프로덕션 빌드 통과. 실제 Jira 계정 없이 합성 MCP의 전체 페이지/새 결과/실패/빈 결과/동시 요청/진행 중 해제/상한과 로컬 Jira 화면 375/1440px를 검증했습니다. [로컬 생성 근거](evidence/fresh-report-results.json). 기존 Zod 주석 경고는 남습니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. 공개 모드는 Mock이고 비공개 Jira 6개 경로는 모두 404입니다. 최신 원본 상태 안내 반영도 확인했습니다. 실제 Jira 재조회는 승인된 로컬 개발 환경에서만 동작합니다. [공개 경계](evidence/public-pm049-results.json).
- 공개 Chromium 375/1440px: 주요 화면/API·Mock 22건·보고서 생성·TO 명시 저장/복원·서식 복사·원본 불변 통과. [배포 회귀](evidence/deployment-pm049-results.json).
- 공개 개선 검증: 제외 사유/이슈 키 검색·원본 상태·세 가지 복사·실패/빈 상태·키보드, 어시스턴트 주간/전체 기간과 담당자/카테고리 분류·수정·복사 실패·조회 실패 시 초안 보존 통과. [보고서 검토](evidence/report-review-public-pm049-results.json), [어시스턴트](evidence/assistant-pm049-results.json).
- 제한: Codex 자동 검증이며 실제 Jira 수정 반영·실계정 장기 인증·타 도구 비교 성과·운영 ROI·사용자 직접 인수는 미실행입니다. 이전 Windows node-server 직접 실행 문제는 재검증하지 않았고 이번 공개 Vercel 환경의 동작으로 대체해 해결했다고 주장하지 않습니다. 후속 근거 문서 push도 같은 커밋의 Vercel 성공 체크·공개 URL을 확인하며 마지막 SHA는 완료 보고에 제공합니다.


## PM-050 — 인수 승인된 합성 완료 후보 검토·선택 반영 배포 (2026-12-21)

- 승인: 사용자 ‘확인 완료하여 커밋 배포해줘’, PM-050의 사용자 체크·검수완료·인수 승인. UAT 원문/메모·직접 검수 대기 표기는 보존하고 채팅 근거를 후속 연결했습니다. 다른 UAT 항목의 사용자 변경은 이번 범위에 포함하지 않고 작업 폴더에 보존했습니다.
- 동기화·커밋: fetch 후 HEAD/origin/main 0/0, 승인 범위 24개 파일만 커밋했습니다. 개인 INTERVIEW·인증정보/.env·캐시·기존 stash는 제외했습니다. 인덱스의 인증정보 패턴·JSON·git diff --cached --check 통과입니다.
- 기능 커밋: 33ccd68eae63ef06adaf662ea51c56375c9e88ec. main push 후 같은 SHA의 Vercel GitHub 체크가 pending → success(Deployment has completed)로 전환됐습니다. 기존 Git 자동 배포이며 별도 소스 업로드/배포 생성 API는 사용하지 않았습니다. [배포 체크](https://vercel.com/howsiwoo/ax-workhub/6ESdzNkYCw3h35j2aUTW51iPHRbg), [Git 근거](evidence/git-deployment-pm050-results.json).
- 릴리스 검증: npm run check·npm test 109/109·Vercel preset 프로덕션 빌드 통과. 기존 Zod PURE 주석 경고는 유지합니다. 세부 계약/경계 시험은 AC-043을 따릅니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. source=mock, WEB-1 합성 완료 후보 및 자동 반영 없음, 로컬 Jira 전용 6개 경로 404 확인. [공개 경계](evidence/public-pm050-results.json).
- 공개 Chromium 375/1440px: 실제 Mock API의 후보·명시 선택·기존 편집/기한 근거 보존·중복 방지·3종 복사·화면 이동·재생성·조건 변경·합성 미조회/실패/부분/빈 상태·저장 없음·원본 불변 통과. [완료 후보 공개 검증](evidence/completion-review-public-pm050-results.json).
- 기존 주요 화면/API·Mock 22건·보고서 생성·서식 복사·TO 명시 저장/복원도 두 화면 크기에서 통과했습니다. [배포 회귀](evidence/deployment-pm050-results.json).
- 실제 Jira 완료 이력 조회·운영 완전성/속도·누락 감소/ROI는 미실행이며 이번 사용자 인수는 Mock 흐름에 한정합니다. 실제 Jira에는 이력 미조회 표시를 유지합니다. 후속 근거 문서 push도 동일 SHA의 Vercel 성공 체크·공개 기능을 확인하고 마지막 커밋은 완료 보고에 제공합니다.


## PM-051 — 데모 범위 확정·실제 완료 이력 보류 문서 배포 (2026-12-21)

- 승인: 사용자가 포트폴리오 데모 목적으로 실제 사내 Jira 완료 이력 조회/코드 연동을 보류하고 1차 설계까지만 유지하며, 완료된 합성 Mock 기능과 관련 문서의 커밋·push(배포)를 요청했습니다. 제품 코드·데이터·실제 조회는 변경하지 않았습니다.
- 범위: 문서/추적 설정 9개 파일. ACCEPTANCE·INTERVIEW·JIRA_PRIVATE_INTEGRATION과 요구/로드맵/결정/판단 기록을 현재 범위에 맞췄습니다. INTERVIEW는 사용자 명시 요청으로 Git 추적에 포함하고 과거 답변·메모를 보존했습니다. 다른 UAT 사용자 수정과 기존 stash는 포함하지 않고 보존했습니다.
- 동기화: fetch 후 HEAD/origin/main 0/0. 인덱스의 범위·Markdown 형식·인증정보 패턴과 이전 메모/사용자 UAT 보존 확인을 통과했습니다. 단위 109건/로컬 타입 검사/로컬 빌드는 PM-050 기존 실행 기록이며 이번 문서 변경에서는 재실행하지 않았습니다.
- 문서 커밋: 2c652dd0f3ffc1129e26688912a9b2248dff4bee. main push의 같은 SHA에서 Vercel 체크 success(Deployment has completed)를 확인했습니다. [배포 체크](https://vercel.com/howsiwoo/ax-workhub/tZqAY8r5Au8SPp7nHUhrPLiJ2Wsf), [Git 근거](evidence/git-deployment-pm051-results.json). 기존 Git 자동 배포이며 별도 소스 업로드/배포 생성 API를 사용하지 않았습니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. source=mock, 실제 Mock API의 WEB-1 합성 완료 후보·자동 반영 없음·비공개 Jira 6개 경로 404를 확인했습니다. [공개 경계](evidence/public-pm051-results.json).
- 공개 Chromium 375/1440px에서 보고서 생성·완료 후보 표시·선택 반영·중복 방지를 재확인했습니다. [공개 데모 확인](evidence/demo-pm051-results.json). 이번 검증을 전체 회귀/새 사용자 직접 인수/실제 Jira 이력이나 운영 성과 검증으로 확대하지 않습니다.
- 실제 완료 이력 지원 도구·권한·페이지/상태 매핑·원본 변경 중 일관성·속도/ROI는 미검증 및 실행 보류입니다. 기존 기초 로컬 Jira 읽기 기록과 이번 추가 이력 확장을 구분합니다. 후속 근거 문서 push도 같은 SHA의 Vercel 성공 체크 및 공개 동작을 확인하고 마지막 커밋은 완료 보고에 제공합니다.


## PM-052 — 시연 순서 가이드·화면 자료 배포 (2026-12-21)

- 승인: 사용자 ‘현재까지 커밋 배포 진행해줘’. 기존 문서와 겹치지 않게 줄인 시연 순서·입력값·예상 화면 가이드, 화면 4장/자동 리허설, 관련 문서 링크와 사용자 UAT 원문 변경을 반영했습니다. 사용자 직접 발표·실측 시간·업무 성과를 새로 완료한 것으로 기록하지 않습니다.
- 범위: 문서·이미지 12개 파일. 제품 코드·Mock 데이터·외부 LLM·실제 Jira 완료 이력 연동은 변경하지 않았습니다. 사용자 체크/메모는 내용을 보존했고 변경 줄 개행만 정리했습니다. 기존 stash·환경변수·인증정보·캐시는 포함하지 않았습니다.
- 검증: 상대 파일 링크·Markdown 형식·PNG 4개·리허설 JSON·인증정보 패턴·UAT 원문 보존 확인 통과. 코드 변경이 없어 이번에 로컬 타입 검사·단위 테스트·로컬 빌드는 재실행하지 않았습니다. 기존 109건 통과 기록은 PM-050 근거로 구분합니다.
- 커밋: 554bd41a9091dc086c76b2a40decdc28e26db7c8. fetch 후 HEAD/origin/main 0/0을 확인하고 main push했으며 동일 SHA의 Vercel 체크 success(Deployment has completed)를 확인했습니다. [배포 체크](https://vercel.com/howsiwoo/ax-workhub/C4jdNUuZV9fEjjWAtDUU32BtApha), [Git 근거](evidence/git-deployment-pm052-results.json). 기존 Git 자동 배포이며 별도 소스 업로드/배포 생성 API는 사용하지 않았습니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. source=mock·WEB-1 합성 후보·본문 자동 삽입 없음·비공개 Jira 6개 경로 404를 확인했습니다. [공개 경계](evidence/public-pm052-results.json).
- 공개 Chromium 375/1440px에서 보고서 생성·완료 후보 표시·선택 반영·중복 방지를 재확인했습니다. [공개 확인](evidence/public-demo-pm052-results.json). 상세 8단계 시연 관찰/화면은 [기존 자동 리허설](evidence/demo-pm052/rehearsal.json)이며 이번 전체 회귀나 사용자 직접 시연으로 확대하지 않습니다.
- 실제 Jira 완료 이력 조회/코드 연동은 PM-051의 보류를 유지하고 운영 효과/ROI는 미측정입니다. 후속 근거 문서 push도 같은 SHA의 Vercel 완료 체크와 공개 동작을 확인하며 마지막 커밋은 완료 보고에 제공합니다.


## PM-055 — 인수 승인된 리소스·설정·담당자 제외 및 저장 보완 배포 (2026-12-21)

- 승인: UAT_REPORT PM-053 체크 6개 및 인수/배포 승인, PM-054 체크 7개·담당자 제외 localStorage 저장 수정 요청·배포 승인과 채팅 ‘uat 작성 완료’. 사용자 체크/메모를 보존하고 저장 보완의 자동 검증을 직접 재검수와 구분했습니다.
- 범위: 42개 파일의 리소스/설정 화면·담당자 공통 제외·인수인계 점검·로컬 리소스 full=true 전체 재조회·기본값/제외 설정 저장·단위/UI 시험·관련 문서. 브라우저 저장은 선택 ID/버전/모드만 허용하며 이름·이슈·초안·인증정보·실제 프로젝트 키는 추가 저장하지 않습니다. 제외 저장 수명은 D029→D030으로 연결했습니다.
- 최종 개발 검증: 타입 검사, 단위 124개(실패 0), Vercel preset 빌드, Mock/합성 로컬 저장·전체 재조회 경로, 375/1440px 신규/설정/메뉴/완료 후보/최신 보고서 회귀 통과. 상세 결과는 AC-047 및 assignee-storage-results 원본을 따릅니다. 기존 Zod 주석 경고가 남으며 실제 회사 ID·이슈를 자동 시험에 사용하지 않았습니다.
- 동기화/보존: fetch 후 HEAD/origin/main 0/0, 인덱스 승인 범위·인증정보 패턴·UAT 원문 보존 및 diff 형식 검사를 통과했습니다. 캐시·환경변수·인증정보·기존 stash는 커밋에서 제외했습니다.
- 기능 커밋: 5275e2bea2b34491fa31f43c80979e15caaead63. main push 후 동일 SHA의 Vercel success(Deployment has completed)를 확인했습니다. [Vercel 배포](https://vercel.com/howsiwoo/ax-workhub/73mUkDYVa917d5JhggPbmaGVvgQE), [Git 배포 근거](evidence/git-deployment-pm055-results.json). 기존 Git 자동 배포이며 별도 소스 업로드/배포 생성 API는 사용하지 않았습니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. source=mock·WEB-1 합성 완료 후보·자동 반영 없음·로컬 Jira 전용 6개 경로 404를 확인했습니다. Chromium 375/1440px에서 담당자 선택/제외·인수인계·보고서/어시스턴트·저장 후 새로고침 복원/명시 삭제·기존 편집 보호·프로젝트/말투 기본값·완료 후보/3종 복사 회귀를 통과했습니다. [공개 검증 원본](evidence/public-pm055-results.json).
- 한계: 실제 완료 이력 추가 연동은 보류, 저장 보완의 사용자 직접 재검수·실계정 장기 운영·시간 절감/ROI는 새로 검증한 것으로 기록하지 않습니다. 위 실제 로컬 기능 사용자 체크는 사용자의 인수 기록이며 Codex가 실데이터를 직접 재조회한 근거로 확대하지 않습니다. 후속 배포 근거 문서 push도 동일 SHA의 Vercel 완료 체크·공개 URL을 확인하고 최종 SHA는 완료 보고에 제공합니다.


## PM-056 — 공개 전 정리 이력의 승인된 원격 반영 (Public 전환 보류)

- 승인: 사용자 ‘확인했어. origin 복원하고 원격 main 강제 푸시 진행해 줘. (Public 전환은 아직 보류)’. 기존 로컬 정리·검증 후 원격 확인 대기는 이 승인으로 해소했습니다.
- 실행: 원격 main이 저장된 이전 값과 일치하는지 읽기 확인한 후 origin을 복원하고, 명시적 force-with-lease로 main만 e083de49368203269d3825ed17c9ac636169b5d3에 갱신했습니다. 다른 브랜치·태그·stash를 원격에 쓰거나 저장소 가시성을 변경하지 않았습니다.
- Git 검증: main 동기화 0/0, 원격 새 mirror clone의 개인 문서 전체 로그 빈 결과/객체 경로 부재, 로컬 개인 문서 ignore·stash 보존 확인. GitHub API의 private=true·visibility=private를 확인했으며 조회 시 fork 수는 0입니다. 내부 캐시·PR 참조까지 제거됐다고 주장하지 않습니다.
- 배포: 동일 SHA의 Vercel success(Deployment has completed)를 확인했습니다. [Vercel 배포](https://vercel.com/howsiwoo/ax-workhub/GXxmSXsSfa6HGFE5czZMkD9cpi37). 기존 Git 자동 배포이며 별도 배포 생성 API를 사용하지 않았습니다.
- 공개 URL: https://ax-workhub-tau.vercel.app. source=mock·합성 완료 후보·자동 반영 없음·로컬 전용 6개 경로 404, Chromium의 설정 제외 목록 저장/새로고침 복원/삭제와 보고서 제외를 확인했습니다. [원격/배포 자동 원본](evidence/public-cleanup-remote-results.json).
- 한계: 타입·126개 단위·Vercel preset 로컬 빌드는 직전 로컬 정리에서 완료한 기록이며 이번 원격 반영에서 재실행하지 않았습니다. 실제 Jira 조회·Public 전환·GitHub 내부 캐시/PR 정리는 실행하지 않았습니다. 후속 기록 커밋은 일반 fast-forward로 반영하고 그 SHA의 Vercel 완료 및 공개 URL도 확인합니다.


## PM-057 — Teams 로컬 전송 경계·인증 차단 판단 기록 릴리스

사용자 “커밋, 푸시 해줘” 승인으로 로컬 전용 Teams 서버 API·확인 UI·Mock 폴백·합성 검증·공개 판단 기록과 Assistant 직무 미분류 문구 생략을 반영합니다. 특정 사용자 인증 정책 유지와 URL 단독 방식 종료 결정은 D032를 따릅니다. OAuth/Graph는 추가하지 않습니다.

최종 개발 검증은 AC-048의 전체 131개 테스트·타입 검사·프로덕션 빌드 통과 및 비밀정보 점검을 사용합니다. 이번 커밋 준비에서는 코드 변경이 없어 재실행하지 않았습니다. fetch 후 main과 origin/main 0/0을 확인했습니다. 환경파일·개인 면접 문서·로그·캐시는 제외합니다. 원격 push·동일 SHA 배포 상태·공개 URL 확인 결과는 후속 근거로 기록합니다.


## PM-059 — 지식 MCP 로컬 체험·공개 스냅샷 미리보기 릴리스

사용자 “커밋, push, 배포 진행해줘” 승인으로 REQ-049/050의 지식 MCP 체험과 합성 스냅샷 미리보기를 반영한다. 원격 fetch 후 main과 origin/main 0/0을 확인했다. 개인 INTERVIEW·.env.local·캐시·기존 미추적 Teams 배포 근거는 제외하며 승인된 기능과 관련 문서만 커밋한다. 기존 Vercel Git 자동 배포를 사용하고 직접 소스 업로드·저장소 가시성 변경은 수행하지 않는다.

공개는 synthetic-v2.0(36노드·48관계)의 사전 생성 응답, 로컬 개발 설정 환경은 SDK stdio이다. Vercel의 엔트리 유무와 관계없이 실제 MCP 프로세스 실행·외부 호출은 허용하지 않는다. 원본 ok/data/meta·지원 입력 한정·출처 배지를 유지한다. 사용자 직접 검수 수행 여부와 공개 자동 검증을 구분한다.

최종 검증·기능 커밋·Vercel 완료 및 공개 URL 결과는 아래 후속 기록에 추가한다.


### PM-059 배포 완료·공개 검증

- 기능 커밋: `e1e2f3332ba1588508f0420f6260a5c3909d0e0b`. 승인 범위 24개 파일을 main에 일반 push했다. 동일 SHA의 Vercel 체크가 pending에서 success(Deployment has completed)로 전환됐다. [Vercel 배포](https://vercel.com/howsiwoo/ax-workhub/22gDAVwtLWpWXwq79T13Uk8viiBt), [Git 배포 근거](evidence/git-deployment-pm059-results.json).
- 공개 체험 URL: https://ax-workhub-tau.vercel.app/knowledge-mcp. 로그인 없이 대표 예시 5개를 한 번씩 눌러 체험할 수 있다. 공개 모드 배지와 snapshot-preview 응답을 확인했다.
- 사전 최종 검증: npm run check 통과, npm test 141/141 통과, NITRO_PRESET=vercel 프로덕션 빌드 통과. 인덱스 인증정보 패턴·환경파일 실제 값 유출 검사 0건, Vercel 산출물의 코드/JSON/HTML/CSS/소스맵 1,224개에서 로컬 작업/사용자 경로 0건, git diff --cached --check 통과. 기존 Zod PURE 주석 경고는 남는다.
- 공개 API: 대표 응답 5개가 원본 사전 생성 JSON과 전체 깊은 동등 비교 통과. 임의 입력·옵션은 UNSUPPORTED_SCENARIO, 허용되지 않은 Tool·추가 실행 필드는 INVALID_ARGUMENT다. Cache-Control no-store와 nosniff, source=mock 및 비공개 Jira 6개 경로의 404를 확인했다. [공개 API 근거](evidence/public-knowledge-api-pm059.json).
- 공개 Chromium 375px·1440px: 대표 예시마다 요청 1회, 키보드 실행, 배지, 원문 근거·JSON, 임의 ID 거절, 요청 중 잠금·통신 실패 안내·가로 넘침 없음·페이지/hydration 오류 0건. [공개 UI 근거](evidence/public-knowledge-ui-pm059.json).
- 기존 공개 회귀: 주요 화면/API, Mock 22건, 보고서 생성·서식 복사·TO 기본값 명시 저장과 새로고침 복원·생성 보고서 자동 저장 없음·원본 불변을 두 너비에서 확인했다. [기존 기능 회귀 근거](evidence/deployment-pm059-results.json).
- 한계: Codex 공개 자동 검증이며 사용자 직접 절차·실기기·스크린리더·실제 조직 데이터·운영 효과를 새로 확인한 것으로 확대하지 않는다. Windows node-server 직접 실행의 기존 Nitro/Icon 초기화 제약은 남으며 Vercel 공개 배포 성공으로 해당 로컬 제약을 해결했다고 주장하지 않는다.

근거 문서 후속 커밋도 기존 Git 자동 배포의 같은 SHA 완료와 공개 URL을 확인하며 마지막 SHA는 최종 보고에 제공한다. 기존 미추적 Teams 배포 근거는 이번 커밋에서 제외해 보존했다. 저장소 가시성·사내 연동 정책은 변경하지 않았다.
