import {
  toggleCaptureAgentEmergency,
  toggleCaptureAgentBreakingNews,
  toggleCaptureAgentCaptionBroadcast,
  toggleCaptureAgentRecording,
} from '../../../services/adminApi'

// 채널 카드(영상/컴팩트/테이블)에서 직접 호출하는 토글 디스패처.
// useCaptureAgent 를 채널마다 인스턴스화하면 WS 연결과 폴링이 과해지므로,
// 대시보드는 직접 fetch 만 하고 다음 10s 폴링이 정합성 검증.
//
// detail: channelDetails[channelId] (signaling_http_url_*, access_code_* 포함)
// variant: 'main' | 'backup'
// action: 'emergency' | 'breakingNews' | 'captionBroadcast' | 'recording'
// next: 다음 enabled 값 (boolean)
export async function toggleChannelAction(detail, variant, action, next) {
  if (!detail) throw new Error('채널 상세가 아직 로드되지 않았습니다')
  const base = variant === 'backup' ? detail.signalingHttpUrlBackup : detail.signalingHttpUrlMain
  const code = variant === 'backup' ? detail.accessCodeBackup    : detail.accessCodeMain
  if (!base || !code) throw new Error('Agent URL / Access Code 가 설정되지 않았습니다')

  switch (action) {
    case 'emergency':        return toggleCaptureAgentEmergency(base, code, next)
    case 'breakingNews':     return toggleCaptureAgentBreakingNews(base, code, next)
    case 'captionBroadcast': return toggleCaptureAgentCaptionBroadcast(base, code, next)
    case 'recording':        return toggleCaptureAgentRecording(base, code, next)
    default:                 throw new Error(`알 수 없는 액션: ${action}`)
  }
}

// channelHealthMap optimistic patch helper.
// 토글 직후 다음 폴링(최대 10s) 전까지 UI 가 새 값을 반영하도록.
export function patchHealthOptimistic(setMap, channelId, variant, fieldPatch) {
  setMap(prev => {
    const entry = prev[channelId]
    if (!entry) return prev
    const v = entry[variant]
    if (!v) return prev
    return {
      ...prev,
      [channelId]: { ...entry, [variant]: { ...v, ...fieldPatch } },
    }
  })
}
