// 공지/업무가이드/캡션로그/프로그램 더미 데이터 (프로토타입 전용)
import { USERS } from './users'

function pad(n) { return String(n).padStart(2, '0') }

// --- 공지사항 ---
export const NOTICES = Array.from({ length: 14 }).map((_, i) => ({
  id: `notice-${String(i + 1).padStart(3, '0')}`,
  title: [
    '6월 정기점검 안내', '신규 채널 추가 공지', '정산 일정 변경', '시스템 업데이트 v2.3',
    '여름철 방송 운영 지침', '교육 일정 안내', '대타 신청 규정 변경', '휴무일 공지',
    '캡션 품질 가이드 개정', '긴급 점검 완료', '연말 정산 안내', '보안 정책 변경',
    '신규 기능 사용법', '문의 채널 변경',
  ][i],
  content: `### 공지 본문 ${i + 1}\n\n자세한 내용은 담당자에게 문의해 주세요.`,
  created_at: `2026-06-${pad((i % 28) + 1)}T09:00:00Z`,
  updated_at: `2026-06-${pad((i % 28) + 1)}T12:30:00Z`,
}))

// --- 업무 가이드 ---
export const WORK_GUIDES = Array.from({ length: 8 }).map((_, i) => ({
  id: `guide-${String(i + 1).padStart(3, '0')}`,
  title: [
    '대기실 입장 절차', '자막 입력 단축키', '대타 작업 흐름', '장비 점검 체크리스트',
    '돌발상황 대응', '품질 기준 요약', '정산 확인 방법', '교육 과정 안내',
  ][i],
  content: `### 가이드 ${i + 1}\n\n단계별 안내가 포함되어 있습니다.`,
  created_at: `2026-05-${pad((i % 28) + 1)}T09:00:00Z`,
  updated_at: `2026-05-${pad((i % 28) + 1)}T10:00:00Z`,
}))

// --- 캡션로그: 내 스케줄 목록 ---
const PROGRAMS = ['KBS 뉴스9', '아침마당', '뉴스데스크', '8뉴스', '6시 내고향', '930 뉴스']
export const CAPTION_SCHEDULES = Array.from({ length: 16 }).map((_, i) => ({
  schedule_id: `sch-${String(i + 1).padStart(4, '0')}`,
  program_name: PROGRAMS[i % PROGRAMS.length],
  broadcast_date: `2026-06-${pad((i % 11) + 1)}`,
  start_time: `${pad(8 + (i % 12))}:00`,
  end_time: `${pad(9 + (i % 12))}:00`,
  log_count: 20 + (i * 7) % 180,
  last_log_at: `2026-06-${pad((i % 11) + 1)}T${pad(9 + (i % 12))}:45:00Z`,
}))

// --- 캡션로그: 스케줄별 로그 ---
export function captionLogsFor(scheduleId) {
  const SAMPLE = [
    '안녕하십니까 KBS 뉴스입니다.',
    '오늘의 주요 소식 전해드리겠습니다.',
    '정부는 오늘 새로운 정책을 발표했습니다.',
    '관련 내용 자세히 살펴보겠습니다.',
    '다음 소식입니다.',
    '날씨 정보 전해드리겠습니다.',
    '이상으로 뉴스를 마치겠습니다.',
  ]
  const workers = USERS.filter(u => u.role_code === 'worker')
  return SAMPLE.map((text, i) => ({
    id: `clog-${scheduleId}-${i + 1}`,
    order_index: i + 1,
    worker_name: workers[i % workers.length].name,
    text,
    source: i % 5 === 0 ? 'resubmit' : 'realtime',
    created_at: `2026-06-01T09:0${i}:00Z`,
  }))
}

// --- 프로그램 ---
const RATINGS = ['전체이용가', '7세이상', '12세이상', '15세이상']
const SUB = ['일반', '보도', '교양', '오락']
export const PROGRAMS_LIST = Array.from({ length: 22 }).map((_, i) => ({
  id: `prog-${String(i + 1).padStart(3, '0')}`,
  name: [
    'KBS 뉴스9', '아침마당', '6시 내고향', '생생정보', '뉴스데스크', '8뉴스',
    '시사기획 창', '다큐인사이트', '한국인의 밥상', '동물의 왕국', '뉴스특보',
    '930 뉴스', '경제콘서트', '스포츠하이라이트', '날씨와 생활', '특집 다큐',
    '시사토론', '연예가중계', '음악방송', '드라마 스페셜', '교양다큐', '어린이 프로',
  ][i],
  rating_label: RATINGS[i % RATINGS.length],
  sub_rating_label: SUB[i % SUB.length],
  is_rerun: i % 5 === 0,
  is_active: i % 11 !== 0,
  description: `프로그램 설명 ${i + 1}`,
}))

export const PROGRAMS_ALL = PROGRAMS_LIST.filter(p => p.is_active).map(p => ({ id: p.id, name: p.name }))
