// 모든 항목은 합성 데이터입니다.
export const mockProjects = [{ key: 'HUB', name: '가상 업무 허브' }, { key: 'WEB', name: '가상 웹 서비스' }, { key: 'LAB', name: '가상 실험 프로젝트' }]
export const dataAsOf = '2026-12-16T03:00:00.000Z'
// 모든 프로젝트·인물·업무는 창작한 합성 데이터입니다. 실제 조직 정보는 사용하지 않습니다.
// 담당자 역할은 표시용이며 discipline은 기존 FE/BE/FE_BE/null 계약을 유지합니다.
const owners = [
  { id: 'mock-1', displayName: '김서연(FE)' },
  { id: 'mock-2', displayName: '박준호(BE)' },
  { id: 'mock-3', displayName: '이하린(FE)' },
  { id: 'mock-4', displayName: '정도윤(BE)' },
  { id: 'mock-5', displayName: '윤가온(PUB)' },
  { id: 'mock-6', displayName: '한유담(PM)' },
  { id: 'mock-7', displayName: '오다온(QA)' },
]
export const mockIssues = [
  { key: ' hub-1 ', project: mockProjects[0], summary: '공통 메뉴 구성', status: 'in_progress', sourceStatus: '진행', assignee: owners[0], discipline: 'FE', dueDate: '2026-12-13', updatedAt: '2026-12-13T23:59:59+09:00' },
  { key: 'HUB-1', project: mockProjects[0], summary: '공통 메뉴 구성', status: 'done', sourceStatus: '완료', assignee: owners[0], discipline: 'FE', dueDate: '2026-12-14', updatedAt: '2026-12-14T00:00:00+09:00' },
  { key: 'HUB-2', project: mockProjects[0], summary: '업무 조회 API 구현', status: 'in_progress', sourceStatus: '진행', assignee: owners[1], discipline: 'BE', dueDate: '2026-12-15', updatedAt: '2026-12-15T10:00:00+09:00' },
  { key: 'HUB-3', project: mockProjects[0], summary: '보고서 데이터 계약 검토', status: 'todo', sourceStatus: '예정', assignee: null, discipline: 'FE_BE', dueDate: '2026-12-15', updatedAt: '2026-12-16T09:00:00+09:00' },
  // 기한(12/10) 뒤에 완료한 합성 이력(12/15)과 일치하도록 마지막 수정 시각을 설정합니다.
  { key: 'WEB-1', project: mockProjects[1], summary: '검색 화면 개선', status: 'done', sourceStatus: '완료', assignee: null, discipline: 'FE', dueDate: '2026-12-10', updatedAt: '2026-12-15T15:00:00+09:00' },
  { key: 'WEB-2', project: mockProjects[1], summary: '상태 매핑 확인', status: 'unknown', sourceStatus: '검토 대기', assignee: null, discipline: null, dueDate: '2026-12-16', updatedAt: '2026-12-16T10:00:00+09:00' },
  { key: 'WEB-3', project: mockProjects[1], summary: '조회 응답 속도 점검', status: 'in_progress', sourceStatus: '진행', assignee: owners[3], discipline: 'BE', dueDate: '2026-12-16', updatedAt: '2026-12-16T11:00:00+09:00' },
  { key: 'HUB-4', project: mockProjects[0], summary: '기획안의 업무 상세 진입 조건 확인', status: 'todo', sourceStatus: '예정', assignee: owners[5], discipline: null, dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'HUB-5', project: mockProjects[0], summary: '업무 상세 API 오류 응답 연동', status: 'in_progress', sourceStatus: '진행', assignee: owners[2], discipline: 'FE_BE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'HUB-6', project: mockProjects[0], summary: '모바일 필터 패널 여백과 포커스 수정', status: 'done', sourceStatus: '완료', assignee: owners[4], discipline: 'FE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'HUB-7', project: mockProjects[0], summary: '배포 전 회귀 QA 체크리스트 점검', status: 'done', sourceStatus: '완료', assignee: owners[6], discipline: null, dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'HUB-8', project: mockProjects[0], summary: '업무 목록 캐시 무효화 조건 검토', status: 'unknown', sourceStatus: '검토 대기', assignee: owners[1], discipline: 'BE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'HUB-9', project: mockProjects[0], summary: '공통 버튼 디자인 시안 확인', status: 'todo', sourceStatus: '예정', assignee: owners[4], discipline: null, dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'HUB-10', project: mockProjects[0], summary: '집계 API의 중복 조회 성능 개선', status: 'in_progress', sourceStatus: '진행', assignee: owners[3], discipline: 'BE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'HUB-11', project: mockProjects[0], summary: '오류 안내 문구와 재시도 UI 수정', status: 'done', sourceStatus: '완료', assignee: owners[0], discipline: 'FE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'HUB-12', project: mockProjects[0], summary: '간헐적 목록 조회 장애 재현 및 원인 점검', status: 'unknown', sourceStatus: '검토 대기', assignee: owners[6], discipline: 'FE_BE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'HUB-13', project: mockProjects[0], summary: '다음 배포 범위와 롤백 절차 확인', status: 'todo', sourceStatus: '예정', assignee: owners[5], discipline: null, dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'LAB-1', project: mockProjects[2], summary: '실험 대시보드 기획과 디자인 확인', status: 'todo', sourceStatus: '예정', assignee: owners[5], discipline: null, dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'LAB-2', project: mockProjects[2], summary: '가상 추천 카드 API 계약 및 화면 연동', status: 'in_progress', sourceStatus: '진행', assignee: owners[2], discipline: 'FE_BE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'LAB-3', project: mockProjects[2], summary: '실험 랜딩 페이지 반응형 UI 수정', status: 'done', sourceStatus: '완료', assignee: owners[4], discipline: 'FE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'LAB-4', project: mockProjects[2], summary: '샘플 검색 API 응답 지연 분석', status: 'in_progress', sourceStatus: '진행', assignee: owners[1], discipline: 'BE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'LAB-5', project: mockProjects[2], summary: '실험 배포 환경 QA와 복구 절차 점검', status: 'done', sourceStatus: '완료', assignee: owners[6], discipline: null, dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
  { key: 'LAB-6', project: mockProjects[2], summary: '실험 결과 검토 상태 매핑 확인', status: 'unknown', sourceStatus: '검토 대기', assignee: owners[3], discipline: 'FE_BE', dueDate: '2026-12-15', updatedAt: '2026-12-15T14:00:00+09:00' },
]
