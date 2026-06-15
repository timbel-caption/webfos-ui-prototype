import { useState, useEffect, useRef, useCallback } from 'react'
import { getChannelLogo } from '../../assets/channelLogos'
import './styles.css'

const HOUR_WIDTH = 80
const TOTAL_WIDTH = 24 * HOUR_WIDTH
const LABEL_WIDTH = 120
const ROW_HEIGHT = 48
const HOURS = Array.from({ length: 24 }, (_, i) => i)

const STATUS_COLORS = {
  scheduled: 'var(--accent)',
  on_air: 'var(--success)',
  completed: 'var(--text-secondary)',
  cancelled: 'var(--error)',
}

function formatDate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getNowMinutes() {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

function ScheduleDailyTimeline({ channels, schedules, selectedDate, onDateChange, onEventClick, onSlotClick }) {
  const scrollRef = useRef(null)
  const [nowMinutes, setNowMinutes] = useState(getNowMinutes)
  const isToday = formatDate(selectedDate) === formatDate(new Date())

  // Update current time line every minute
  useEffect(() => {
    if (!isToday) return
    const id = setInterval(() => setNowMinutes(getNowMinutes()), 60000)
    return () => clearInterval(id)
  }, [isToday])

  // Auto-scroll to current time on mount / date change
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    if (isToday) {
      const nowPx = (getNowMinutes() / 1440) * TOTAL_WIDTH
      el.scrollLeft = Math.max(0, nowPx - el.clientWidth / 2)
    } else {
      el.scrollLeft = 0
    }
  }, [selectedDate, isToday])

  // Group schedules by channel
  const dayStart = new Date(selectedDate)
  dayStart.setHours(0, 0, 0, 0)
  const dayEnd = new Date(dayStart)
  dayEnd.setDate(dayEnd.getDate() + 1)

  const schedulesByChannel = {}
  channels.forEach((b) => { schedulesByChannel[b.id] = [] })
  schedules.forEach((s) => {
    const start = new Date(s.scheduled_start_at)
    const end = new Date(s.scheduled_end_at)
    if (end <= dayStart || start >= dayEnd) return
    const bid = s.channel_id
    if (!schedulesByChannel[bid]) schedulesByChannel[bid] = []
    schedulesByChannel[bid].push(s)
  })

  const goToday = useCallback(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const nextDay = new Date(today)
    nextDay.setDate(nextDay.getDate() + 1)
    onDateChange(today.toISOString(), nextDay.toISOString(), today)
  }, [onDateChange])

  const goPrev = useCallback(() => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() - 1)
    d.setHours(0, 0, 0, 0)
    const next = new Date(d)
    next.setDate(next.getDate() + 1)
    onDateChange(d.toISOString(), next.toISOString(), d)
  }, [selectedDate, onDateChange])

  const goNext = useCallback(() => {
    const d = new Date(selectedDate)
    d.setDate(d.getDate() + 1)
    d.setHours(0, 0, 0, 0)
    const next = new Date(d)
    next.setDate(next.getDate() + 1)
    onDateChange(d.toISOString(), next.toISOString(), d)
  }, [selectedDate, onDateChange])

  const handleRowClick = (e, channelId) => {
    if (!onSlotClick) return
    // Don't trigger if user clicked on a bar
    if (e.target.closest('.timeline-bar')) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const minutes = Math.floor((x / TOTAL_WIDTH) * 1440)
    const hours = Math.floor(minutes / 60)
    const mins = Math.floor(minutes / 15) * 15 % 60
    const clickedTime = new Date(selectedDate)
    clickedTime.setHours(hours, mins, 0, 0)
    onSlotClick(channelId, clickedTime)
  }

  const getBarStyle = (schedule) => {
    const start = new Date(schedule.scheduled_start_at)
    const end = new Date(schedule.scheduled_end_at)
    const clampedStart = start < dayStart ? dayStart : start
    const clampedEnd = end > dayEnd ? dayEnd : end
    const startMin = (clampedStart - dayStart) / 60000
    const durationMin = (clampedEnd - clampedStart) / 60000
    return {
      left: `${(startMin / 1440) * 100}%`,
      width: `${(durationMin / 1440) * 100}%`,
      backgroundColor: STATUS_COLORS[schedule.status_code] || STATUS_COLORS.scheduled,
    }
  }

  return (
    <div className="daily-timeline">
      <div className="daily-timeline-header">
        <button className="btn btn-secondary btn-sm" onClick={goPrev}>← 이전</button>
        <span className="daily-timeline-date">
          {formatDate(selectedDate)}
          {isToday && ' (오늘)'}
        </span>
        <button className="btn btn-secondary btn-sm" onClick={goNext}>다음 →</button>
        {!isToday && (
          <button className="btn btn-secondary btn-sm" onClick={goToday} style={{ marginLeft: 8 }}>오늘</button>
        )}
      </div>

      <div className="timeline-container">
        {/* Fixed channel labels */}
        <div className="timeline-labels">
          <div className="timeline-label timeline-label-header" />
          {channels.map((b) => {
            const logoSrc = getChannelLogo(b.logo_url)
            return (
              <div key={b.id} className="timeline-label">
                {logoSrc
                  ? <img className="timeline-label-logo" src={logoSrc} alt={b.name} />
                  : <span className="timeline-label-fallback">{b.name.slice(0, 2)}</span>
                }
                <span className="timeline-label-name">{b.name}</span>
              </div>
            )
          })}
        </div>

        {/* Scrollable timeline area */}
        <div className="timeline-scroll" ref={scrollRef}>
          <div className="timeline-grid" style={{ width: TOTAL_WIDTH }}>
            {/* Hour header */}
            <div className="timeline-hour-header">
              {HOURS.map((h) => (
                <div key={h} className="timeline-hour-cell" style={{ width: HOUR_WIDTH }}>
                  {String(h).padStart(2, '0')}
                </div>
              ))}
            </div>

            {/* Channel rows */}
            {channels.map((b) => (
              <div
                key={b.id}
                className="timeline-row"
                style={{ height: ROW_HEIGHT }}
                onClick={(e) => handleRowClick(e, b.id)}
              >
                {/* Hour grid lines */}
                {HOURS.map((h) => (
                  <div
                    key={h}
                    className="timeline-hour-line"
                    style={{ left: (h / 24) * 100 + '%' }}
                  />
                ))}

                {/* Schedule bars */}
                {(schedulesByChannel[b.id] || []).map((s) => (
                  <div
                    key={s.id}
                    className="timeline-bar"
                    style={getBarStyle(s)}
                    title={`${s.program_name} (${new Date(s.scheduled_start_at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })} ~ ${new Date(s.scheduled_end_at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })})`}
                    onClick={(e) => {
                      e.stopPropagation()
                      onEventClick && onEventClick(s)
                    }}
                  >
                    <span className="timeline-bar-text">{s.program_name}</span>
                  </div>
                ))}

                {/* Current time line */}
                {isToday && (
                  <div
                    className="timeline-now"
                    style={{ left: `${(nowMinutes / 1440) * 100}%` }}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default ScheduleDailyTimeline
