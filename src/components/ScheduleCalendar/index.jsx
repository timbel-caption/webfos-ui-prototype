import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import timeGridPlugin from '@fullcalendar/timegrid'
import interactionPlugin from '@fullcalendar/interaction'
import './styles.css'

const STATUS_COLORS = {
  scheduled: 'var(--accent)',
  on_air: 'var(--success)',
  completed: 'var(--text-secondary)',
  cancelled: 'var(--error)',
}

function ScheduleCalendar({ schedules, onEventClick, onDateSelect, onDatesChange }) {
  const events = schedules.map((s) => ({
    id: s.id,
    title: s.program_name,
    start: s.scheduled_start_at,
    end: s.scheduled_end_at,
    backgroundColor: STATUS_COLORS[s.status_code] || STATUS_COLORS.scheduled,
    borderColor: STATUS_COLORS[s.status_code] || STATUS_COLORS.scheduled,
    extendedProps: s,
  }))

  const handleEventClick = (info) => {
    if (onEventClick) {
      onEventClick(info.event.extendedProps)
    }
  }

  const handleDateSelect = (info) => {
    if (onDateSelect) {
      onDateSelect(info.startStr, info.endStr)
    }
  }

  const handleDatesSet = (info) => {
    if (onDatesChange) {
      onDatesChange(info.start.toISOString(), info.end.toISOString())
    }
  }

  return (
    <div className="schedule-calendar">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
        initialView="dayGridMonth"
        headerToolbar={{
          left: 'prev,next today',
          center: 'title',
          right: 'dayGridMonth,timeGridWeek',
        }}
        locale="ko"
        selectable
        selectMirror
        events={events}
        eventClick={handleEventClick}
        select={handleDateSelect}
        datesSet={handleDatesSet}
        height="auto"
        buttonText={{
          today: '오늘',
          month: '월간',
          week: '주간',
        }}
        eventTimeFormat={{
          hour: '2-digit',
          minute: '2-digit',
          meridiem: false,
          hour12: false,
        }}
      />
    </div>
  )
}

export default ScheduleCalendar
