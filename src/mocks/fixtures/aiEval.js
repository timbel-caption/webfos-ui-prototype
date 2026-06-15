// AI 품질 평가 더미 데이터 (프로토타입 전용)
import { CHANNELS } from './channels'

const activeChannels = CHANNELS.filter(c => c.is_active)
const CATEGORY_KEYS = ['stt', 'category', 'subtitle', 'breaking_news', 'correction']

export const AI_EVAL_SESSIONS = Array.from({ length: 9 }).map((_, i) => {
  const ch = activeChannels[i % activeChannels.length]
  const scores = {}
  CATEGORY_KEYS.forEach((k, ki) => {
    scores[k] = { score: 3 + ((i + ki) % 3), note: ['양호', '보통', '우수'][(i + ki) % 3] }
  })
  return {
    id: `sess-${String(i + 1).padStart(3, '0')}`,
    channel_id: ch.id,
    channel_code: ch.code,
    channel_name: ch.name,
    title: `${ch.name} 품질평가 #${i + 1}`,
    status: i === 0 ? 'recording' : 'completed',
    started_at: `2026-06-${String((i % 11) + 1).padStart(2, '0')}T08:00:00Z`,
    ended_at: i === 0 ? null : `2026-06-${String((i % 11) + 1).padStart(2, '0')}T10:00:00Z`,
    record_count: 30 + i * 8,
    category_scores: scores,
  }
})

export function aiEvalRecords() {
  const records = Array.from({ length: 24 }).map((_, i) => {
    const isStt = i % 2 === 0
    return isStt
      ? {
          id: `rec-${i + 1}`,
          session_id: 'sess-001',
          kind: 'stt',
          service: null,
          ts_us: 1718087400000000 + i * 5000000,
          speaker: i % 2,
          tags: i % 4 === 0 ? ['error'] : [],
          payload: { text: `STT 인식 결과 문장 ${i + 1}` },
        }
      : {
          id: `rec-${i + 1}`,
          session_id: 'sess-001',
          kind: 'llm',
          service: CATEGORY_KEYS[i % CATEGORY_KEYS.length],
          ts_us: 1718087402000000 + i * 5000000,
          speaker: null,
          tags: [],
          payload: {
            ok: true, status: 200, elapsed_ms: 200 + i * 5, isMatch: i % 3 === 0,
            reason: '판별 사유 예시', system: '시스템 프롬프트', user: '사용자 입력', response: '모델 응답',
          },
        }
  })
  return { records, total: records.length, all_tags: ['error', 'repetition', 'urgent'] }
}

export const AI_EVAL_STATS = {
  buckets: Array.from({ length: 7 }).map((_, i) => {
    const categories = {}
    CATEGORY_KEYS.forEach((k, ki) => {
      categories[k] = { avg: 3 + ((i + ki) % 3) * 0.5, n: 5 - (i % 3) }
    })
    return {
      bucket: `2026-06-${String(i + 1).padStart(2, '0')}`,
      session_count: 3 + (i % 4),
      categories,
    }
  }),
  category_keys: CATEGORY_KEYS,
}

export const AI_EVAL_TRANSCRIPT = {
  stt: '원본 STT 텍스트입니다. 교정 전 결과.',
  corrected: '원본 STT 텍스트입니다. 교정 후 결과.',
  answer_key: '관리자 입력 정답지 텍스트.',
  corrections: [
    { original: '교정전단어', corrected: '교정후단어' },
  ],
}
