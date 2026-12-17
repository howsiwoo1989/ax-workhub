// 모든 항목은 합성 데이터입니다.
export const mockProjects = [{ key: 'HUB', name: '가상 업무 허브' }, { key: 'WEB', name: '가상 웹 서비스' }, { key: 'LAB', name: '가상 실험 프로젝트' }]
export const dataAsOf = '2026-12-16T03:00:00.000Z'
const owner = { id: 'mock-1', displayName: '가상 담당자' }
export const mockIssues = [
  { key: ' hub-1 ', project: mockProjects[0], summary: '공통 메뉴 구성', status: 'in_progress', sourceStatus: '진행', assignee: owner, discipline: 'FE', updatedAt: '2026-12-13T23:59:59+09:00' },
  { key: 'HUB-1', project: mockProjects[0], summary: '공통 메뉴 구성', status: 'done', sourceStatus: '완료', assignee: owner, discipline: 'FE', updatedAt: '2026-12-14T00:00:00+09:00' },
  { key: 'HUB-2', project: mockProjects[0], summary: '업무 조회 API 구현', status: 'in_progress', sourceStatus: '진행', assignee: owner, discipline: 'BE', updatedAt: '2026-12-15T10:00:00+09:00' },
  { key: 'HUB-3', project: mockProjects[0], summary: '보고서 데이터 계약 검토', status: 'todo', sourceStatus: '예정', assignee: null, discipline: 'FE_BE', updatedAt: '2026-12-16T09:00:00+09:00' },
  { key: 'WEB-1', project: mockProjects[1], summary: '검색 화면 개선', status: 'done', sourceStatus: '완료', assignee: null, discipline: 'FE', updatedAt: '2026-12-10T15:00:00+09:00' },
  { key: 'WEB-2', project: mockProjects[1], summary: '상태 매핑 확인', status: 'unknown', sourceStatus: '검토 대기', assignee: null, discipline: null, updatedAt: '2026-12-16T10:00:00+09:00' },
  { key: 'WEB-3', project: mockProjects[1], summary: '조회 응답 속도 점검', status: 'in_progress', sourceStatus: '진행', assignee: owner, discipline: 'BE', updatedAt: '2026-12-16T11:00:00+09:00' },
]
