// (value=windows-agent PromptStore key, label=어드민 향 한글 명칭)
// 두 시스템(서버 라이브러리 ↔ windows-agent) 사이의 동기 작업이 추가될 때
// value 가 그대로 매칭되도록 키는 windows-agent 와 동일하게 유지.
export const PROMPT_ROLES = [
  { value: 'content_classifier',        label: '카테고리 판별' },
  { value: 'subtitle_status_analyzer',  label: '자막필요 판별' },
  { value: 'caption_broadcast_monitor', label: '폐쇄자막 송출 모니터' },
  { value: 'breaking_news_monitor',     label: '긴급 속보/특보 모니터' },
  { value: 'subtitle_corrector',        label: '자막 교정' },
]

export const PROMPT_ROLE_LABEL = Object.fromEntries(
  PROMPT_ROLES.map((r) => [r.value, r.label]),
)
