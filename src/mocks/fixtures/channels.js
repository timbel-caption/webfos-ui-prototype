// 채널 더미 데이터 (프로토타입 전용)
// 관리자 채널 목록(full) + 대시보드 채널(live_status 포함) 양쪽에서 파생.

export const CHANNELS = [
  { code: 'KBS1', name: 'KBS 1TV' },
  { code: 'KBS2', name: 'KBS 2TV' },
  { code: 'MBC', name: 'MBC TV' },
  { code: 'SBS', name: 'SBS TV' },
  { code: 'EBS1', name: 'EBS 1TV' },
  { code: 'YTN', name: 'YTN' },
  { code: 'JTBC', name: 'JTBC' },
  { code: 'TVN', name: 'tvN' },
  { code: 'CHA', name: '채널A' },
  { code: 'MBN', name: 'MBN' },
  { code: 'KBSN', name: 'KBS NEWS' },
  { code: 'SBSB', name: 'SBS Biz' },
].map((c, i) => {
  const id = `ch-${String(i + 1).padStart(3, '0')}`
  const sourceType = i % 3 === 0 ? 'whip' : 'hls'
  return {
    id,
    code: c.code,
    name: c.name,
    channel_type: i % 2 === 0 ? 'TERRESTRIAL' : 'CABLE',
    source_type: sourceType,
    logo_url: '',
    signaling_ws_url_main: sourceType === 'whip' ? `wss://signal.example.com/${c.code.toLowerCase()}/main` : '',
    signaling_ws_url_backup: sourceType === 'whip' ? `wss://signal.example.com/${c.code.toLowerCase()}/backup` : '',
    signaling_http_url_main: '',
    signaling_http_url_backup: '',
    access_code_main: `AC-${c.code}-M`,
    access_code_backup: `AC-${c.code}-B`,
    caption_url_main: `https://caption.example.com/${c.code.toLowerCase()}/main`,
    caption_url_backup: `https://caption.example.com/${c.code.toLowerCase()}/backup`,
    description: `${c.name} 송출 채널`,
    is_active: i !== 11, // 마지막 하나는 비활성 예시
  }
})

// 대시보드용 — live_status / total_participants 포함
export const DASHBOARD_CHANNELS = CHANNELS.filter(c => c.is_active).map((c, i) => {
  const active = i % 2 === 0
  const numMain = active ? (3 + (i % 5)) : 0
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    logo_url: c.logo_url,
    source_type: c.source_type,
    total_participants: numMain,
    live_status: [
      {
        variant: 'main',
        is_room_active: active,
        room_name: `${c.code.toLowerCase()}-main`,
        num_participants: numMain,
      },
      {
        variant: 'backup',
        is_room_active: false,
        room_name: `${c.code.toLowerCase()}-backup`,
        num_participants: 0,
      },
    ],
  }
})

// 공개 채널 목록 (id/name/code/logo)
export const PUBLIC_CHANNELS = CHANNELS.filter(c => c.is_active).map(c => ({
  id: c.id,
  name: c.name,
  code: c.code,
  logo_url: c.logo_url,
}))
