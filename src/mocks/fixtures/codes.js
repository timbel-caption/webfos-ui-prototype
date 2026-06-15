// 공통코드 더미 데이터 (프로토타입 전용)

// group -> codes
export const CODE_GROUPS_MAP = {
  REQUEST_TYPE: [
    { code_value: 'NORMAL', code_label: '일반신청' },
    { code_value: 'SUBSTITUTE', code_label: '대타신청' },
    { code_value: 'URGENT', code_label: '긴급신청' },
  ],
  APPLICATION_GRADE: [
    { code_value: 'A', code_label: 'A등급' },
    { code_value: 'B', code_label: 'B등급' },
    { code_value: 'C', code_label: 'C등급' },
    { code_value: 'MIXED', code_label: '혼합' },
  ],
  BROADCAST_TYPE: [
    { code_value: 'LIVE', code_label: '생방송' },
    { code_value: 'RECORDED', code_label: '녹화방송' },
    { code_value: 'RERUN', code_label: '재방송' },
    { code_value: 'SPECIAL', code_label: '특집' },
  ],
  ROLE: [
    { code_value: 'admin', code_label: '관리자' },
    { code_value: 'worker', code_label: '작업자' },
    { code_value: 'reviewer', code_label: '검수자' },
    { code_value: 'student', code_label: '교육생' },
  ],
  CHANNEL_TYPE: [
    { code_value: 'TERRESTRIAL', code_label: '지상파' },
    { code_value: 'CABLE', code_label: '종합편성/케이블' },
  ],
}

export const CODE_GROUPS = Object.keys(CODE_GROUPS_MAP)

// group/index 별 안정적인 id 부여하여 codes 배열 생성
export function codesForGroup(group) {
  const list = CODE_GROUPS_MAP[group] || []
  return list.map((c, i) => ({
    id: `code-${group}-${i + 1}`,
    code_group: group,
    code_value: c.code_value,
    code_label: c.code_label,
    sort_order: i + 1,
    is_active: true,
  }))
}
