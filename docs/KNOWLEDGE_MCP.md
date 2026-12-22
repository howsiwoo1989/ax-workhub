# 지식 MCP 체험 — 로컬 실서버와 공개 스냅샷 미리보기

## 목적과 범위

REQ-049 / PM-058은 로컬 실서버 체험이며 REQ-050 / PM-059로 공개 정적 미리보기를 추가했다. 별도 enterprise-knowledge-mcp의 동일 합성 지식 그래프를 조회한다. Jira 연동·업무 보고서·Teams·평가 CLI와 데이터나 인증을 결합하지 않는다. 외부 LLM·쓰기 Tool·저장을 추가하지 않았다.

## 로컬 실행

1. enterprise-knowledge-mcp 폴더에서 `npm run build`로 dist/server.js를 준비한다.
2. ax-workhub의 **Git 제외된 .env.local**에 아래 형식으로 서버 파일의 실제 절대 경로를 추가한다. 기존 다른 설정은 보존한다.

```dotenv
KNOWLEDGE_MCP_ENTRY=<로컬 서버 JavaScript 절대 경로>
```

위 경로는 예시이며 실제 체크아웃 경로로 바꾼다. .env.example은 빈 키와 주석만 제공한다. 서버 파일을 브라우저 폼·URL 파라미터·API 본문으로 전달하지 않는다.

3. ax-workhub에서 실행한다. `dev:mock`도 .env.local을 서버 환경에 로드하므로 Jira 연결 없이 지식 MCP만 체험할 수 있다.

```powershell
npm run dev:mock
```

4. 표시된 `http://127.0.0.1:3000/knowledge-mcp` 또는 LNB의 **지식 MCP 체험**을 연다. 진입 시 Tool 자동 호출은 없다. **대표 예시 버튼**은 조건 설정과 조회를 한 번에 실행하며, **조회 실행**으로 직접 입력을 실행할 수도 있다. 설정을 변경했다면 개발 서버를 재시작한다.

## 직접 확인할 네 가지 흐름

| 체험 | 시작 입력 | 볼 내용 |
| --- | --- | --- |
| 검색 | 로그인, 노드 종류 전체 | 검색 결과 2개, 노드 종류·ID·본문·상태 |
| 영향 범위 분석 | SPEC-001, 깊이 3 | 영향 경로 11개, TC-006까지 3단계 경로 |
| 누락·차단 탐지 | 전체, 차단 토글 켬 | 누락 요구사항 3개, 차단 항목 3개와 source/target 근거 |
| 근거 추적 | TC-001, 깊이 2, 원문 근거 켬 | 연결 Spec/Requirement/Issue/TC, 원문 검증 포인트, PARTIAL |

수치는 synthetic-v2.0 스냅샷 기준이다. 깊이 1로 영향 조회를 다시 실행하면 일부 범위 안내와 DEPTH_LIMIT를 볼 수 있다. 없는 ID는 명시적 오류, 일치하지 않는 검색어는 정상 빈 결과다. 차단·원문 옵션을 끄면 해당 정보를 미조회 상태로 표시한다. 카드와 경로 아래의 **실제 Tool 입력·응답 JSON 보기**는 입력과 검증된 성공 응답을 펼쳐 보여 준다. 외부 서버의 원시 오류 메시지는 경로·비밀정보 노출을 피하려고 고정 안내로 바꾼다.

## 실행 경계

- Nuxt 개발 모드이며 KNOWLEDGE_MCP_ENTRY가 있어야 한다. 프로덕션·VERCEL·VERCEL_ENV·CI에서는 경로가 설정돼 있어도 실행하지 않는다.
- 미설정·공개 환경은 HTTP 정상 응답으로 `status:disabled`, **로컬 MCP 설정이 없어 실행하지 않았습니다**를 반환한다. 설정 파일 경로도 반환하지 않는다.
- 활성 API는 loopback Host·로컬 socket·동일 Origin을 검사하고 교차 출처를 거부한다. Nitro 개발 프록시가 socket 주소를 제공하지 않는 경우에도 개발 모드와 Host/Origin 검사를 함께 적용한다. 개발 서버는 기존 실행 스크립트처럼 127.0.0.1에 바인딩한다.
- POST `/api/knowledge-mcp`는 `{ tool, arguments }`만 허용한다. 4개 Tool 및 모든 입력·응답을 Zod로 검증한다. 명령·실행 경로·URL은 입력으로 받을 수 없다.
- 고정된 `process.execPath`와 관리자가 설정한 JavaScript 절대 경로 1개로 stdio를 연결한다. shell을 사용하지 않으며 URL·UNC·상대 경로·명령 파일을 설정으로도 거부한다. 설정된 실행 파일은 사용자가 신뢰하는 로컬 코드여야 한다.
- SDK 기본 OS 환경 이외에 앱 환경변수를 자식에게 전달하지 않는다. stderr는 응답·로그로 내보내지 않는다. 경로는 server 코드만 읽고 공개 runtimeConfig에 넣지 않는다.
- 총 호출 제한 10초, 탐색 깊이 1~6, 요청 페이지 최대 50개, Tool 응답 1MiB·stdio 수신 버퍼 2MiB 상한을 둔다. enterprise 서버의 100노드 상한도 유지된다. 시간 초과·성공·실패 후 연결을 닫고 재시도하지 않는다. 최대 2개 동시 호출을 허용한다.
- 결과는 화면 메모리에서만 보관하며 모드·조건 변경 시 지운다. localStorage·서버 영구 저장·외부 LLM 전송이 없다. `Cache-Control: private, no-store`를 적용한다.

## 검증

```powershell
npm test
npm run typecheck
npm run build
```

실제 enterprise 서버를 설정한 로컬 개발 서버를 별도 포트 3028로 띄운 상태에서는 다음으로 체험 화면을 검사할 수 있다. 해당 스크립트는 서버를 직접 시작하지 않는다.

```powershell
$env:KNOWLEDGE_TEST_BASE_URL='http://127.0.0.1:3028'
node scripts/check-knowledge-mcp.mjs
```

새 합성 계약 테스트는 `tests/knowledge-mcp.test.ts`와 `tests/fixtures/knowledge-server.mjs`를 사용한다. 실제 enterprise 서버의 전체 정답 회귀는 그 저장소의 테스트 책임이며 ax-workhub 테스트에 다른 저장소 경로를 고정하지 않는다. 최종 실행 결과는 ACCEPTANCE AC-049를 기준으로 한다. 사용자 직접 검수·인수·커밋·push·공개 배포는 아직 수행하지 않았다.


## 공개 미리보기 (PM-059, 현재 정책)

D033의 공개 비활성 정책은 D034의 명시적 정적 미리보기로 변경됐다. 로컬 실행 조건·동일 Origin 검증·SDK stdio는 유지한다. KNOWLEDGE_MCP_ENTRY가 없는 개발 환경과 production/Vercel/CI는 설정값 유무와 무관하게 정적 미리보기다. 로컬 실행 실패를 미리보기로 대체하지 않는다.

server/data/knowledge-preview.json은 enterprise 합성 fixture의 synthetic-v2.0(36노드·48관계)에서 생성한 읽기 전용 응답이다. 원본 정답 fixture 17개와 실제 SDK stdio 응답을 깊은 동등 비교한 후, 네트워크 차단 환경의 같은 서버에서 대표 응답 5개를 생성했다. Tool 논리 응답의 ok/data/meta와 배열 순서를 유지하며 API envelope에 mode를 추가한다. 서버 전용 JSON이고 클라이언트는 대표 입력 목록만 포함한다. 브라우저 JSON 확인란에서는 Tool 입력과 응답 출처를 함께 확인한다.

| 대표 예시 | 지원 입력 |
| --- | --- |
| 검색 로그인 | query=로그인, limit=20, offset=0, 필터 없음 |
| 영향 FEAT-001 | nodeId=FEAT-001, maxDepth=3 |
| 영향 SPEC-001 | nodeId=SPEC-001, maxDepth=3 |
| 누락·차단 전체 조회 (빈칸) | featureId 생략, includeBlocked=true, limit=20, offset=0 |
| 근거 추적 TC-001 | nodeId=TC-001, maxDepth=2, includeEvidence=true |

각 버튼은 한 번 클릭으로 위 입력과 조회를 실행한다. 정적 미리보기에서 모든 키·값이 일치하지 않으면 UNSUPPORTED_SCENARIO로 대표 예시 사용을 안내한다. 유효하지 않은 요청은 INVALID_ARGUMENT다. 다른 검색어·필터·페이지·깊이·옵션 조합은 미지원이며 로컬 실서버에서는 기존 Tool 지원 범위를 그대로 사용한다. 요청 시 프로세스·외부 통신·그래프 계산·저장이 없다.

스냅샷 갱신 시 원본 합성 fixture 검증 → 실제 SDK 응답과 정답 17개 비교 → 위 입력으로 응답 캡처 → 로컬 경로·URL·이메일 유사 패턴 및 합성 출처 검토 → 계약 테스트 순으로 수행한다. 원본 저장소나 엔트리의 로컬 절대 경로는 결과 JSON·클라이언트·공개 예제에 넣지 않는다.

프로덕션 UI 자동 검증은 로컬의 빌드 서버를 실행한 뒤 다음 명령으로 수행한다. 공개 Vercel 배포 검증과는 구분한다.

```powershell
$env:KNOWLEDGE_TEST_BASE_URL='http://127.0.0.1:3039'
node scripts/check-knowledge-preview.mjs
```

로컬 실서버 개발 UI 검증은 별도 로컬 개발 서버 주소와 KNOWLEDGE_TEST_MODE=local-stdio를 지정해 같은 스크립트를 사용한다. 실행 결과 기준은 AC-050이며 사용자 직접 검수·최종 인수·공개 배포는 별도 대기다.



### PM-059 릴리스 승인 상태

사용자가 “커밋, push, 배포 진행해줘”로 승인했다. 이 문서의 배포 대기는 승인 전 기록이며 최종 배포 근거는 DEPLOYMENT PM-059을 따른다. 공개 URL은 https://ax-workhub-tau.vercel.app/knowledge-mcp 이다. 공개 UI 자동 검증은 KNOWLEDGE_TEST_BASE_URL에 이 공개 데모의 origin을 지정해 같은 스크립트로 실행한다. 지정된 공개 데모 또는 로컬 주소만 허용하며 공개 local-stdio 검증은 거부한다.
