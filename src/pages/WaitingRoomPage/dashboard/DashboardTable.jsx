import { useEffect, useMemo, useState } from 'react'
import FavoriteToggle from './FavoriteToggle'

// ── 공용 helper ─────────────────────────────────────────────────────────

function hasVariantUrl(detail, variant) {
  if (!detail) return false
  return variant === 'backup' ? !!detail.signalingWsUrlBackup : !!detail.signalingWsUrlMain
}
function formatFaultDuration(ms) {
  if (typeof ms !== 'number' || ms <= 0) return ''
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  return `${Math.floor(s / 60)}m ${s % 60}s`
}

// ── ON/OFF 토글 (단일 톤) ─────────────────────────────────────────────
// disabled (오프라인) → "—"
// loading             → "..."
// active=true         → ON (accent)
// active=false        → OFF (회색)
function RowToggle({ active, loading, disabled, onClick }) {
  if (disabled) return <span className="wrm-dash-row-toggle disabled">—</span>
  const handle = (e) => {
    e.stopPropagation()
    if (loading || !onClick) return
    onClick(!active)
  }
  return (
    <button
      type="button"
      className={`wrm-dash-row-toggle ${active ? 'on' : 'off'} ${loading ? 'loading' : ''}`}
      onClick={handle}
      disabled={loading}
    >
      {loading ? '...' : (active ? 'ON' : 'OFF')}
    </button>
  )
}

// ── 설명 인라인 편집 셀 ──────────────────────────────────────────────
// 클릭 → input. Enter 또는 blur 시 저장, Esc 시 취소.
// value 가 외부에서 변경되면 (state 갱신 후 reflect) 편집중이 아닐 때만 sync.
function DescriptionCell({ channelId, value, onSave }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(value || '')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!editing) setDraft(value || '')
  }, [value, editing])

  const commit = async () => {
    if (saving) return
    const next = draft.trim()
    if (next === (value || '').trim()) {
      setEditing(false)
      return
    }
    setSaving(true)
    try {
      await onSave?.(channelId, next)
    } catch (err) {
      console.error('[DashboardTable] description save failed:', err)
      // 실패 시 원래 값 복원
      setDraft(value || '')
    } finally {
      setSaving(false)
      setEditing(false)
    }
  }

  if (!editing) {
    return (
      <span
        className="wrm-dash-desc"
        onClick={(e) => { e.stopPropagation(); if (onSave) setEditing(true) }}
        title={onSave ? '클릭하여 편집' : (value || '')}
      >
        {value
          ? value
          : <em className="wrm-dash-desc-empty">{onSave ? '설명 추가…' : '—'}</em>}
      </span>
    )
  }
  return (
    <input
      className="wrm-dash-desc-input"
      autoFocus
      value={draft}
      disabled={saving}
      onChange={(e) => setDraft(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit() }
        if (e.key === 'Escape') { e.preventDefault(); setDraft(value || ''); setEditing(false) }
      }}
      onBlur={commit}
      maxLength={200}
    />
  )
}

// ── 채널 행 ──────────────────────────────────────────────────────────
// 변형(M/B) 선택은 더 이상 사용자 토글하지 않음 — main 우선 자동 선택.
// 채널명 왼쪽에 M/B 상태 dot 두 개로 변형별 online 시각화만.
function ChannelRow({
  room, channel, detail, health, favorited,
  onToggleFavorite, onToggleAction, actionLoadingSet,
  onClick, onUpdateDescription,
}) {
  const mainOnline = !!health?.main?.online
  const backupOnline = !!health?.backup?.online
  const mainAvailable = hasVariantUrl(detail, 'main')
  const backupAvailable = hasVariantUrl(detail, 'backup')

  // 표시할 variant — main 우선, 없으면 backup
  const variant = useMemo(() => {
    if (mainOnline) return 'main'
    if (backupOnline) return 'backup'
    if (mainAvailable) return 'main'
    return backupAvailable ? 'backup' : 'main'
  }, [mainOnline, backupOnline, mainAvailable, backupAvailable])
  const h = variant === 'backup' ? health?.backup : health?.main
  const available = variant === 'backup' ? backupAvailable : mainAvailable
  const offline = !available || !h?.online

  const onRowClick = (e) => {
    if (e.target.closest('button') || e.target.closest('input')) return
    onClick?.()
  }

  // 자막 상태 셀 — 단일 톤 (정상/미송출/—)
  const renderSubtitle = () => {
    if (offline) return <span className="wrm-dash-subtitle-state">—</span>
    const f = h?.faults?.subtitle_not_emitted
    if (f?.active) {
      return (
        <span className="wrm-dash-subtitle-state critical">
          미송출 {formatFaultDuration(f.durationMs)}
        </span>
      )
    }
    return <span className="wrm-dash-subtitle-state ok">정상</span>
  }

  return (
    <tr className="wrm-dash-row" onClick={onRowClick}>
      <td className="wrm-dash-cell-fav">
        <FavoriteToggle favorited={favorited} onToggle={onToggleFavorite} />
      </td>
      <td className="wrm-dash-cell-name">
        <span className="wrm-dash-row-variant-dots" title="M/B 변형별 online 상태">
          <span className={`wrm-dash-row-variant-dot${mainOnline ? ' on' : ''}`} />
          <span className={`wrm-dash-row-variant-dot${backupOnline ? ' on' : ''}`} />
        </span>
        <span className="wrm-dash-row-name">{room.channelName}</span>
      </td>
      <td className="wrm-dash-cell-desc">
        <DescriptionCell
          channelId={room.channelId}
          value={channel?.description}
          onSave={onUpdateDescription}
        />
      </td>
      <td className="wrm-dash-cell-subtitle">{renderSubtitle()}</td>
      <td>
        <RowToggle
          active={!!h?.emergencyBroadcast}
          loading={actionLoadingSet?.has('emergency')}
          disabled={offline}
          onClick={onToggleAction ? (next) => onToggleAction(variant, 'emergency', next) : null}
        />
      </td>
      <td>
        <RowToggle
          active={h?.breakingNewsEnabled !== false}
          loading={actionLoadingSet?.has('breakingNews')}
          disabled={offline}
          onClick={onToggleAction ? (next) => onToggleAction(variant, 'breakingNews', next) : null}
        />
      </td>
      <td>
        <RowToggle
          active={h?.captionBroadcastEnabled !== false}
          loading={actionLoadingSet?.has('captionBroadcast')}
          disabled={offline}
          onClick={onToggleAction ? (next) => onToggleAction(variant, 'captionBroadcast', next) : null}
        />
      </td>
      <td>
        <RowToggle
          active={!!h?.recording}
          loading={actionLoadingSet?.has('recording')}
          disabled={offline}
          onClick={onToggleAction ? (next) => onToggleAction(variant, 'recording', next) : null}
        />
      </td>
    </tr>
  )
}

// ── 테이블 본체 ──────────────────────────────────────────────────────
// 송출 모니터링 전용. 시스템 모드 분기 제거. 카드/테이블 토글 사라짐.
export default function DashboardTable({
  rooms, channels, channelDetails, channelHealthMap,
  favorites, onToggleFavorite,
  onToggleAction, actionLoadingByChannel, onSelectChannel,
  onUpdateChannelDescription,
}) {
  // channelId → channel 객체 매핑 (description lookup 용)
  const channelMap = useMemo(() => {
    const m = new Map()
    if (Array.isArray(channels)) {
      for (const ch of channels) m.set(ch.id, ch)
    }
    return m
  }, [channels])

  return (
    <div className="wrm-dash-table-wrap">
      <table className="wrm-dash-table">
        <thead>
          <tr>
            <th aria-label="즐겨찾기" />
            <th>채널</th>
            <th>설명</th>
            <th>자막</th>
            <th>자동송출</th>
            <th>속보/특보</th>
            <th>폐쇄자막</th>
            <th>녹화</th>
          </tr>
        </thead>
        <tbody>
          {rooms.map(room => (
            <ChannelRow
              key={room.channelId}
              room={room}
              channel={channelMap.get(room.channelId)}
              detail={channelDetails[room.channelId]}
              health={channelHealthMap[room.channelId]}
              favorited={favorites.has(room.channelId)}
              onToggleFavorite={(next) => onToggleFavorite?.(room.channelId, next)}
              onToggleAction={onToggleAction
                ? (variant, action, next) => onToggleAction(room.channelId, variant, action, next)
                : null}
              actionLoadingSet={actionLoadingByChannel?.[room.channelId]}
              onClick={() => onSelectChannel?.(room.channelId)}
              onUpdateDescription={onUpdateChannelDescription}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}
