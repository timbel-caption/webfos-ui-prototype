const ICON = { good: '🟢', fair: '🟡', poor: '🔴', unknown: '⚪' }

export default function NetworkBadge({ net }) {
  if (!net) return <span className="wrm-net-badge" title="네트워크 정보 없음">⚪</span>
  const { quality, rttMs, jitterMs, lossPct, updatedAt } = net
  const cls = quality === 'good' ? 'good' : quality === 'fair' ? 'fair' : quality === 'poor' ? 'poor' : 'unknown'
  const tip = [
    rttMs != null && `RTT ${Math.round(rttMs)}ms`,
    jitterMs != null && `Jitter ${Math.round(jitterMs)}ms`,
    lossPct != null && `손실 ${lossPct.toFixed(1)}%`,
    updatedAt && `업데이트 ${new Date(updatedAt).toLocaleTimeString('ko-KR')}`,
  ].filter(Boolean).join(' · ')
  return <span className="wrm-net-badge" title={tip}>{ICON[cls] ?? '⚪'}</span>
}
