export const navigation = [
  { path: '/dashboard', label: '대시보드', english: 'Dashboard', icon: 'i-lucide-layout-dashboard', description: '프로젝트의 흐름을 한눈에 확인하세요.', phase: '2단계', detail: '프로젝트별 업무 수와 진행·완료 현황을 Mock 데이터로 연결할 예정입니다.' },
  { path: '/projects', label: '프로젝트', english: 'Projects', icon: 'i-lucide-folder-kanban', description: '흩어진 업무를 프로젝트 중심으로 모으세요.', phase: '2단계', detail: '프로젝트 필터와 업무 목록을 추가합니다. 담당자와 상태는 원본에 있는 값만 표시합니다.' },
  { path: '/ai-report', label: '주간 보고서', english: 'AI Report', icon: 'i-lucide-file-text', description: '취합은 간결하게, 검토는 명확하게.', phase: '3단계', detail: '날짜 범위 선택, 규칙 기반 보고서 생성, Markdown 수정과 복사를 추가할 예정입니다.' },
  { path: '/resource', label: '리소스', english: 'Resource', icon: 'i-lucide-users', description: '담당자·직무별 업무 분포를 확인하세요.', phase: '구현 완료', detail: '기존 조회 이슈를 프로젝트·담당자·직무별로 집계하고 근거를 확인합니다.' },
  { path: '/ai-assistant', label: 'AI 어시스턴트', english: 'AI Assistant', icon: 'i-lucide-sparkles', description: '업무 템플릿으로 초안을 만들고 근거와 함께 검토하세요.', phase: 'MVP 이후', detail: 'Mock 이슈와 규칙으로 점검 메시지·현황 요약·팔로업 초안을 만듭니다. 수정·복사·화면 내 확정을 지원하며 실제 LLM API 호출이나 메시지 전송은 없습니다.' },
  { path: '/settings', label: '설정', english: 'Settings', icon: 'i-lucide-settings-2', description: '처리 정책과 기본 설정을 확인하세요.', phase: '구현 완료', detail: '읽기 전용 정책과 프로젝트·완료 후보 표시·말투 기본값을 관리합니다.' },
  { path: '/knowledge-mcp', label: '지식 MCP 체험', english: 'Knowledge MCP', icon: 'i-lucide-network', description: '합성 지식의 연결·영향·누락·근거를 직접 조회하세요.', phase: '읽기 전용', detail: '설정된 로컬에서는 MCP 서버를 호출하고 공개 데모에서는 동일 합성 스냅샷의 정적 미리보기를 제공합니다.' },
] as const
