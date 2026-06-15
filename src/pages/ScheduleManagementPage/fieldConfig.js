// 편성 목록 인라인 편집 — 필드별 수정 가능 여부를 한 곳에서 선언.
//
// editable: true | false | (row) => boolean
//   - true/false  : 정적으로 수정 가능/불가
//   - 함수        : 행 데이터에 따라 동적으로 결정 (예: 종료미정이면 종료시간 잠금)
//   - is_group 행 : 아래 isFieldEditable 에서 항상 읽기전용으로 강제
//
// 특정 필드를 읽기전용으로 바꾸려면 이 객체에서 editable 만 false 로 바꾸면
// 그리드 렌더링과 [적용] 저장 양쪽에 즉시 반영된다.

export const SCHEDULE_FIELD_CONFIG = {
  channel_id:          { editable: true },
  program_name:        { editable: true },
  broadcast_date:      { editable: true },
  start_time:          { editable: true },
  end_time:            { editable: (row) => !row.is_end_undetermined },
  worker_count:        { editable: true },
  status_code:         { editable: true },
  broadcast_type:      { editable: true },
  rating_id:           { editable: true },
  sub_rating_id:       { editable: true },
  request_type:        { editable: true },
  application_grade:   { editable: true },
  is_end_undetermined: { editable: true },
  description:         { editable: true },
  prompt_set_id:       { editable: true },
}

/** 편집 가능한(설정에 등록된) 필드 목록. handleBatchSave 의 안전장치로도 사용. */
export const EDITABLE_FIELDS = Object.keys(SCHEDULE_FIELD_CONFIG)

/**
 * 주어진 필드를 해당 행에서 수정할 수 있는지.
 * 그룹 행은 집계 행이므로 항상 읽기전용.
 */
export function isFieldEditable(field, row) {
  if (!row || row.is_group) return false
  const cfg = SCHEDULE_FIELD_CONFIG[field]
  if (!cfg) return false
  return typeof cfg.editable === 'function' ? !!cfg.editable(row) : !!cfg.editable
}
