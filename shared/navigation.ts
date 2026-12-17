export const navigation = [
  { path: '/dashboard', label: '대시보드', english: 'Dashboard', icon: 'i-lucide-layout-dashboard', description: '프로젝트의 흐름을 한눈에 확인하세요.', phase: '2단계', detail: '프로젝트별 업무 수와 진행·완료 현황을 Mock 데이터로 연결할 예정입니다.' },
  { path: '/projects', label: '프로젝트', english: 'Projects', icon: 'i-lucide-folder-kanban', description: '흩어진 업무를 프로젝트 중심으로 모으세요.', phase: '2단계', detail: '프로젝트 필터와 업무 목록을 추가합니다. 담당자와 상태는 원본에 있는 값만 표시합니다.' },
  { path: '/ai-report', label: '주간 보고서', english: 'AI Report', icon: 'i-lucide-file-text', description: '취합은 간결하게, 검토는 명확하게.', phase: '3단계', detail: '날짜 범위 선택, 규칙 기반 보고서 생성, Markdown 수정과 복사를 추가할 예정입니다.' },
  { path: '/resource', label: '리소스', english: 'Resource', icon: 'i-lucide-users', description: '팀의 업무 분포를 이해하는 공간입니다.', phase: 'MVP 이후', detail: '담당자별 업무 분포를 근거와 함께 제공합니다. 현재는 리소스 분석을 수행하지 않습니다.' },
  { path: '/ai-assistant', label: 'AI 어시스턴트', english: 'AI Assistant', icon: 'i-lucide-sparkles', description: '업무 맥락을 이해하는 도우미를 준비합니다.', phase: 'MVP 이후', detail: 'LLM 활용 타당성과 검증 방법을 확인한 뒤 도입합니다. 현재 AI 호출이나 대화 기능은 없습니다.' },
  { path: '/settings', label: '설정', english: 'Settings', icon: 'i-lucide-settings-2', description: '워크스페이스의 연결을 관리하는 공간입니다.', phase: 'MVP 이후', detail: '외부 서비스 연결과 저장 설정은 후속 범위입니다. 현재 계정이나 API Key를 입력할 필요가 없습니다.' },
] as const
