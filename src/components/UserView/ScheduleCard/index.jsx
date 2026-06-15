import './styles.css'

const STATUS_MAP = {
  scheduled: { label: '예정', className: 'uv-status-scheduled' },
  on_air: { label: '방송중', className: 'uv-status-onair' },
  completed: { label: '완료', className: 'uv-status-completed' },
}

function ScheduleCard({ schedule, onClick }) {
  const status = STATUS_MAP[schedule.status_code] || { label: schedule.status_code, className: '' }

  return (
    <div className="uv-schedule-card" onClick={onClick} style={{ cursor: onClick ? 'pointer' : 'default' }}>
      <div className="uv-schedule-card-header">
        <h3 className="uv-schedule-card-title">{schedule.program_name}</h3>
        <span className={`uv-schedule-card-status ${status.className}`}>{status.label}</span>
      </div>

      <div className="uv-schedule-card-meta">
        {schedule.channel_name && (
          <span className="uv-schedule-card-channel">{schedule.channel_name}</span>
        )}
        {schedule.broadcast_date && (
          <span className="uv-schedule-card-date">{schedule.broadcast_date}</span>
        )}
        {schedule.start_time && (
          <span className="uv-schedule-card-time">
            {schedule.start_time}{schedule.end_time ? ` ~ ${schedule.end_time}` : ''}
            {schedule.is_end_undetermined && ' (종료미정)'}
          </span>
        )}
      </div>

      {schedule.description && (
        <p className="uv-schedule-card-desc">{schedule.description}</p>
      )}

      <div className="uv-schedule-card-footer">
        {schedule.worker_count > 0 && (
          <span className="uv-schedule-card-workers">인원 {schedule.worker_count}명</span>
        )}
        {schedule.rating_label && (
          <span className="uv-schedule-card-rating">{schedule.rating_label}</span>
        )}
      </div>
    </div>
  )
}

export default ScheduleCard
