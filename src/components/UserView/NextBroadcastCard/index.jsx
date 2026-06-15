import { useState, useEffect, useMemo } from 'react'
import './styles.css'

function pad2(n) {
  return String(n).padStart(2, '0')
}

function formatCountdown(diffMs) {
  if (diffMs <= 0) return null
  const totalSec = Math.floor(diffMs / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  return { days, hours, minutes, seconds }
}

function NextBroadcastCard({ schedule, following, onEnter }) {
  const [now, setNow] = useState(() => Date.now())

  // 카운트다운 — 1초마다 갱신. 방송이 없으면 setInterval 미설정.
  useEffect(() => {
    if (!schedule) return
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [schedule])

  const status = useMemo(() => {
    if (!schedule || !schedule.scheduled_start_at) return { kind: 'empty' }
    const startTs = new Date(schedule.scheduled_start_at).getTime()
    const endTs = schedule.scheduled_end_at
      ? new Date(schedule.scheduled_end_at).getTime()
      : null

    if (startTs <= now && (endTs === null || now <= endTs)) {
      return { kind: 'airing' }
    }
    if (startTs > now) {
      return { kind: 'upcoming', countdown: formatCountdown(startTs - now) }
    }
    return { kind: 'ended' }
  }, [schedule, now])

  if (!schedule) {
    return (
      <div className="next-broadcast-card next-broadcast-empty">
        <div className="nb-empty-content">
          <div className="nb-empty-icon" aria-hidden>📅</div>
          <div>
            <div className="nb-empty-title">예정된 방송이 없습니다</div>
            <div className="nb-empty-sub">스케쥴 신청에서 방송을 신청해보세요</div>
          </div>
        </div>
      </div>
    )
  }

  const isAiring = status.kind === 'airing'

  return (
    <div className={`next-broadcast-card${isAiring ? ' is-airing' : ''}`}>
      <div className="nb-top">
        <div className="nb-main">
          <div className="nb-label">
            {isAiring ? (
              <span className="nb-badge nb-badge-airing">● 진행 중</span>
            ) : (
              <span className="nb-badge">다음 방송</span>
            )}
          </div>
          <div className="nb-program">{schedule.program_name || '제목 없음'}</div>
          <div className="nb-channel">{schedule.channel_name || '-'}</div>

          <div className="nb-time-row">
            <span className="nb-date">{schedule.broadcast_date}</span>
            <span className="nb-sep">·</span>
            <span className="nb-time">
              {schedule.start_time}
              {schedule.end_time ? ` ~ ${schedule.end_time}` : ''}
            </span>
          </div>
        </div>

        <div className="nb-countdown-block">
          {status.kind === 'upcoming' && status.countdown && (
            <div className="nb-countdown">
              {status.countdown.days > 0 ? (
                <>
                  <span className="nb-cd-value">{status.countdown.days}</span>
                  <span className="nb-cd-unit">일</span>
                  <span className="nb-cd-value">{pad2(status.countdown.hours)}</span>
                  <span className="nb-cd-unit">시간</span>
                  <span className="nb-cd-value">{pad2(status.countdown.minutes)}</span>
                  <span className="nb-cd-unit">분</span>
                </>
              ) : status.countdown.hours > 0 ? (
                <>
                  <span className="nb-cd-value">{pad2(status.countdown.hours)}</span>
                  <span className="nb-cd-unit">:</span>
                  <span className="nb-cd-value">{pad2(status.countdown.minutes)}</span>
                  <span className="nb-cd-unit">:</span>
                  <span className="nb-cd-value">{pad2(status.countdown.seconds)}</span>
                </>
              ) : (
                <>
                  <span className="nb-cd-value nb-cd-imminent">{pad2(status.countdown.minutes)}</span>
                  <span className="nb-cd-unit">:</span>
                  <span className="nb-cd-value nb-cd-imminent">{pad2(status.countdown.seconds)}</span>
                </>
              )}
            </div>
          )}
          {isAiring && <div className="nb-airing-text">진행 중</div>}
          {status.kind === 'ended' && <div className="nb-ended-text">종료</div>}

          {schedule.channel_id && (
            <button
              className={`nb-enter-btn${isAiring ? ' is-airing' : ''}`}
              onClick={() => onEnter?.(schedule.channel_id)}
            >
              {isAiring ? '지금 진입' : '작업방 열기'}
            </button>
          )}
        </div>
      </div>

      {following && (
        <div className="nb-following">
          <span className="nb-following-label">다음 예정</span>
          <span className="nb-following-meta">
            <span className="nb-following-time">
              {following.broadcast_date} {following.start_time}
              {following.end_time ? ` ~ ${following.end_time}` : ''}
            </span>
            <span className="nb-following-sep">·</span>
            <span className="nb-following-channel">{following.channel_name || '-'}</span>
            <span className="nb-following-sep">·</span>
            <span className="nb-following-program">{following.program_name || '제목 없음'}</span>
          </span>
        </div>
      )}
    </div>
  )
}

export default NextBroadcastCard
