import { useState, useEffect, useMemo, useCallback } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useDashboardSchedules, DAY_LABELS, fmt } from '../../hooks/userView/useDashboardSchedules'
import {
  listPublicChannels,
  listPublicNotices,
  listPublicWorkGuides,
} from '../../api/scheduleApi'
import { getChannelLogo } from '../../assets/channelLogos'
import MarkdownDocViewerModal from '../../components/MarkdownDocViewerModal'
import './styles.css'

const UPCOMING_SCHEDULE_LIMIT = 5

function formatScheduleDate(dateStr, today) {
  if (!dateStr) return '-'
  const todayStr = fmt(today)
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  const tomorrowStr = fmt(tomorrow)

  const d = new Date(dateStr + 'T00:00:00')
  const dayLabel = DAY_LABELS[d.getDay()]
  const month = d.getMonth() + 1
  const date = d.getDate()

  if (dateStr === todayStr) return `오늘 (${dayLabel})`
  if (dateStr === tomorrowStr) return `내일 (${dayLabel})`
  return `${month}/${date} (${dayLabel})`
}

function formatScheduleTime(s) {
  if (!s.start_time) return ''
  return s.end_time ? `${s.start_time} ~ ${s.end_time}` : s.start_time
}

function MarkdownDocListPanel({ title, items, emptyMessage, onSelect }) {
  return (
    <section className="user-dash-panel user-dash-panel-fixed">
      <header className="user-dash-panel-header">
        <h3>{title}</h3>
      </header>
      <div className="user-dash-panel-body">
        {items.length === 0 ? (
          <div className="user-dash-empty">{emptyMessage}</div>
        ) : (
          <ul className="user-dash-doc-list">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="user-dash-doc-item"
                  onClick={() => onSelect(item)}
                  title={item.title}
                >
                  <span className="user-dash-doc-title">{item.title}</span>
                  <span className="user-dash-doc-date">
                    {item.updated_at ? new Date(item.updated_at).toLocaleDateString('ko-KR') : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

const DELIVERY_METHODS = [
  { broadcaster: 'KBS',  channels: 'KBS 1TV, KBS 2TV, KBS NEWS', type: '지상파', ingest: 'WHIP (WebRTC)', caption: 'KBS 자체 자막 API',   signal: 'SDI → WebRTC GW', backup: 'HLS Fallback',        note: 'Main/Backup 이중화, 자막 별도 WS 수신' },
  { broadcaster: 'MBC',  channels: 'MBC TV',                     type: '지상파', ingest: 'WHIP (WebRTC)', caption: 'MBC 폐쇄자막 연동',    signal: 'SDI → WebRTC GW', backup: 'HLS Fallback',        note: 'Signaling 서버 이중화, 긴급방송 자동 감지' },
  { broadcaster: 'SBS',  channels: 'SBS TV, SBS Biz',            type: '지상파', ingest: 'HLS',           caption: 'SBS 자막 서버 연동',    signal: 'HLS Origin → CDN', backup: 'Secondary Origin',    note: 'SBS Biz 동일 인프라, 스포츠 편성표 파서 지원' },
  { broadcaster: 'EBS',  channels: 'EBS 1TV',                    type: '지상파', ingest: 'WHIP (WebRTC)', caption: 'EBS 자막 API',          signal: 'SDI → WebRTC GW', backup: 'HLS Fallback',        note: '교육방송 특성상 자막 정확도 우선' },
  { broadcaster: 'YTN',  channels: 'YTN',                        type: '보도',   ingest: 'HLS',           caption: '실시간 STT 기반',       signal: 'HLS Origin → CDN', backup: 'Secondary Origin',    note: '24시간 뉴스, 속보/특보 자동 감지 활성화' },
  { broadcaster: 'JTBC', channels: 'JTBC',                       type: '종편',   ingest: 'HLS',           caption: 'JTBC 자막 서버 연동',   signal: 'HLS Origin → CDN', backup: 'Secondary Origin',    note: '종편 공통 인프라' },
  { broadcaster: 'tvN',  channels: 'tvN',                        type: 'CJ ENM', ingest: 'WHIP (WebRTC)', caption: 'CJ ENM 통합 자막',      signal: 'SDI → WebRTC GW', backup: 'HLS Fallback',        note: 'CJ ENM 통합 플랫폼 경유' },
  { broadcaster: '채널A', channels: '채널A',                     type: '종편',   ingest: 'HLS',           caption: '자체 자막 서버',        signal: 'HLS Origin → CDN', backup: 'Secondary Origin',    note: '종편 공통 인프라' },
  { broadcaster: 'MBN',  channels: 'MBN',                        type: '종편',   ingest: 'HLS',           caption: '자체 자막 서버',        signal: 'HLS Origin → CDN', backup: 'Secondary Origin',    note: '종편 공통 인프라' },
]

const TYPE_CLS = { '지상파': 'terrestrial', '보도': 'news', '종편': 'general', 'CJ ENM': 'cable' }

function BroadcasterDeliveryPanel() {
  return (
    <section className="user-dash-panel user-dash-panel-flex">
      <header className="user-dash-panel-header">
        <h3>방송사별 송출 방법 정리</h3>
      </header>
      <div className="user-dash-panel-body">
        <div className="user-dash-delivery-wrap">
          <table className="user-dash-delivery-table">
            <thead>
              <tr>
                <th>방송사</th>
                <th>채널</th>
                <th>분류</th>
                <th>송출 방식</th>
                <th>자막 연동</th>
                <th>신호 소스</th>
                <th>백업</th>
                <th>비고</th>
              </tr>
            </thead>
            <tbody>
              {DELIVERY_METHODS.map((r) => (
                <tr key={r.broadcaster}>
                  <td className="ud-del-name">{r.broadcaster}</td>
                  <td className="ud-del-channels">{r.channels}</td>
                  <td><span className={`ud-del-badge ${TYPE_CLS[r.type] || ''}`}>{r.type}</span></td>
                  <td><span className={`ud-del-badge ${r.ingest.includes('WHIP') ? 'webrtc' : 'hls'}`}>{r.ingest}</span></td>
                  <td>{r.caption}</td>
                  <td className="ud-del-secondary">{r.signal}</td>
                  <td className="ud-del-secondary">{r.backup}</td>
                  <td className="ud-del-secondary">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

function MyScheduleSidebarPanel({ schedules, today, onOpenWaitingRoom, onStartWork }) {
  return (
    <section className="user-dash-panel user-dash-side-panel user-dash-panel-fixed">
      <header className="user-dash-panel-header">
        <h3>내 스케쥴</h3>
      </header>
      <div className="user-dash-panel-body user-dash-schedule-body">
        {schedules.length === 0 ? (
          <div className="user-dash-empty">예정된 스케쥴이 없습니다.</div>
        ) : (
          <ul className="user-dash-schedule-list">
            {schedules.map((s) => {
              const dateLabel = formatScheduleDate(s.broadcast_date, today)
              const timeStr = formatScheduleTime(s)
              const metaParts = [dateLabel, timeStr].filter(Boolean)
              return (
                <li
                  key={s.id}
                  className="user-dash-schedule-row"
                  onClick={() => s.channel_id && onOpenWaitingRoom(s.channel_id)}
                  role={s.channel_id ? 'button' : undefined}
                  tabIndex={s.channel_id ? 0 : undefined}
                  title={s.channel_id ? '대기실 열기' : ''}
                >
                  <div className="user-dash-schedule-row-main">
                    <div className="user-dash-schedule-row-title">
                      {s.program_name || '(프로그램 미지정)'}
                    </div>
                    <div className="user-dash-schedule-row-meta">
                      {metaParts.join(' · ')}
                      {s.channel_name && (
                        <>
                          {metaParts.length > 0 && ' · '}
                          {s.channel_name}
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="user-dash-schedule-action"
                    onClick={(e) => { e.stopPropagation(); onStartWork(s) }}
                    disabled={!s.channel_id}
                    title={s.channel_id ? '작업실 새 창 열기' : '채널 정보가 없습니다'}
                  >
                    작업 시작
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

function ChannelShortcutsPanel({ channels, onSelect }) {
  return (
    <section className="user-dash-panel user-dash-side-panel user-dash-panel-flex">
      <header className="user-dash-panel-header">
        <h3>채널 바로가기</h3>
      </header>
      <div className="user-dash-panel-body">
        {channels.length === 0 ? (
          <div className="user-dash-empty">활성 채널이 없습니다.</div>
        ) : (
          <ul className="user-dash-channel-list">
            {channels.map((ch) => {
              const logo = getChannelLogo(ch.logo_url || ch.code)
              return (
                <li key={ch.id}>
                  <button
                    type="button"
                    className="user-dash-channel-item"
                    onClick={() => onSelect(ch.id)}
                    title={ch.name}
                  >
                    <span className="user-dash-channel-logo">
                      {logo ? (
                        <img src={logo} alt="" />
                      ) : (
                        <span className="user-dash-channel-logo-fallback">{ch.name?.charAt(0) || '?'}</span>
                      )}
                    </span>
                    <span className="user-dash-channel-name">{ch.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

function UserDashboardPage() {
  const { user } = useAuth()
  const { mySchedules } = useDashboardSchedules(user?.id)

  const [notices, setNotices] = useState([])
  const [guides, setGuides] = useState([])
  const [channels, setChannels] = useState([])
  const [viewerDoc, setViewerDoc] = useState(null)

  useEffect(() => {
    listPublicNotices(5)
      .then((d) => setNotices(d.notices || []))
      .catch(() => setNotices([]))
    listPublicWorkGuides(5)
      .then((d) => setGuides(d.guides || []))
      .catch(() => setGuides([]))
    listPublicChannels()
      .then((data) => setChannels(Array.isArray(data) ? data : []))
      .catch(() => setChannels([]))
  }, [])

  const today = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])
  const todayStr = fmt(today)

  // mySchedules 중 오늘 이후만 + 날짜·시간순 오름차순 + 상위 N개
  const upcomingSchedules = useMemo(() => {
    return [...mySchedules]
      .filter((s) => (s.broadcast_date || '') >= todayStr)
      .sort((a, b) => {
        const dCmp = (a.broadcast_date || '').localeCompare(b.broadcast_date || '')
        if (dCmp !== 0) return dCmp
        return (a.start_time || '').localeCompare(b.start_time || '')
      })
      .slice(0, UPCOMING_SCHEDULE_LIMIT)
  }, [mySchedules, todayStr])

  const handleOpenWaitingRoom = useCallback((channelId) => {
    if (!channelId) return
    const w = window.open(
      `/channel/${encodeURIComponent(channelId)}`,
      'webfos-work',
      'width=1600,height=900',
    )
    if (w) w.focus()
  }, [])

  const handleStartWork = useCallback((schedule) => {
    if (!schedule.channel_id) return
    const url = `/channel/${encodeURIComponent(schedule.channel_id)}/work?scheduleId=${encodeURIComponent(schedule.id)}`
    const w = window.open(url, 'webfos-work', 'width=1600,height=900')
    if (w) w.focus()
  }, [])

  return (
    <div className="user-dash">
      <div className="user-dash-main">
        <div className="user-dash-top-row">
          <MarkdownDocListPanel
            title="업무 가이드"
            items={guides}
            emptyMessage="등록된 업무 가이드가 없습니다."
            onSelect={setViewerDoc}
          />
          <MarkdownDocListPanel
            title="공지사항"
            items={notices}
            emptyMessage="등록된 공지사항이 없습니다."
            onSelect={setViewerDoc}
          />
        </div>
        <BroadcasterDeliveryPanel />
      </div>

      <aside className="user-dash-side">
        <MyScheduleSidebarPanel
          schedules={upcomingSchedules}
          today={today}
          onOpenWaitingRoom={handleOpenWaitingRoom}
          onStartWork={handleStartWork}
        />
        <ChannelShortcutsPanel
          channels={channels}
          onSelect={handleOpenWaitingRoom}
        />
      </aside>

      <MarkdownDocViewerModal
        isOpen={!!viewerDoc}
        doc={viewerDoc}
        onClose={() => setViewerDoc(null)}
      />
    </div>
  )
}

export default UserDashboardPage
