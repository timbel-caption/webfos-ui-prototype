import { useState, useEffect, useCallback, useMemo } from 'react'
import { useSchedules } from '../../hooks/useSchedules'
import { useChannels } from '../../hooks/useChannels'
import { useRatings } from '../../hooks/useRatings'
import { fetchCodesByGroup, notifySettingsChange, fetchPromptSets } from '../../services/adminApi'
import { useToast } from '../../contexts/ToastContext'
import { validateBroadcastTime } from '../../utils/broadcastTime'
import { isFieldEditable, EDITABLE_FIELDS } from './fieldConfig'
import { CellText, CellNumber, CellDate, CellTime, CellSelect, CellCheckbox } from './InlineCells'
import { buildGroupColorMap } from './groupColors'
import ScheduleFormModal from '../../components/ScheduleFormModal'
import WorkerAssignModal from '../../components/WorkerAssignModal'
import ScheduleCalendar from '../../components/ScheduleCalendar'
import ScheduleDailyTimeline from '../../components/ScheduleDailyTimeline'
import ConfirmModal from '../../components/ConfirmModal'
import ScheduleUploadModal from '../../components/ScheduleUploadModal'
import DataTable from '../../components/DataTable'
import './styles.css'

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']
const STYLE_TERTIARY = { color: 'var(--text-tertiary)' }

const STATUS_LABELS = {
  scheduled: '예정',
  on_air: '방송중',
  completed: '완료',
  cancelled: '취소',
}

const STATUS_OPTIONS = Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label }))

// 시간/날짜 계열 필드 — 하나라도 변경되면 서버 파생값 재계산을 위해 묶어서 전송한다.
const TIME_FIELDS = ['broadcast_date', 'start_time', 'end_time', 'is_end_undetermined']

function ScheduleManagementPage() {
  const {
    schedules, page, pageSize, loading, error, hasMore,
    loadSchedules, createSchedule, updateSchedule, deleteSchedule,
    ungroupSchedule, batchPublish,
  } = useSchedules()
  const { channels, loadChannels } = useChannels()
  const { rootRatings, ratingsTree, loadRootRatings, loadRatingsTree } = useRatings()
  const { showToast } = useToast()

  const [activeTab, setActiveTab] = useState('all')
  const [viewMode, setViewMode] = useState('grid')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [filterRatingId, setFilterRatingId] = useState('')
  const [filterBroadcastType, setFilterBroadcastType] = useState('')
  const [channelId, setChannelId] = useState('')
  const [dateRange, setDateRange] = useState({ start: null, end: null })
  const [dailyDate, setDailyDate] = useState(() => {
    const d = new Date(); d.setHours(0, 0, 0, 0); return d
  })
  const [formOpen, setFormOpen] = useState(false)
  const [editSchedule, setEditSchedule] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [defaultDate, setDefaultDate] = useState('')
  const [defaultStartTime, setDefaultStartTime] = useState('')
  const [defaultEndTime, setDefaultEndTime] = useState('')
  const [requestTypes, setRequestTypes] = useState([])
  const [applicationGrades, setApplicationGrades] = useState([])
  const [broadcastTypes, setBroadcastTypes] = useState([])
  const [promptSets, setPromptSets] = useState([])

  const [pendingChanges, setPendingChanges] = useState({})

  // 그룹 생성/해제용 선택 상태
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [uploadOpen, setUploadOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [assignTarget, setAssignTarget] = useState(null)

  useEffect(() => {
    loadChannels(1)
    loadRootRatings()
    loadRatingsTree()
    fetchCodesByGroup('REQUEST_TYPE')
      .then((data) => setRequestTypes(data.codes || []))
      .catch(() => {})
    fetchCodesByGroup('APPLICATION_GRADE')
      .then((data) => setApplicationGrades(data.codes || []))
      .catch(() => {})
    fetchCodesByGroup('BROADCAST_TYPE')
      .then((data) => setBroadcastTypes(data.codes || []))
      .catch(() => {})
    fetchPromptSets()
      .then((res) => setPromptSets(Array.isArray(res?.sets) ? res.sets : []))
      .catch(() => {})
  }, [loadChannels, loadRootRatings, loadRatingsTree])

  const reload = useCallback((p = 1, append = false) => {
    const params = { page: p }
    if (viewMode === 'calendar') {
      params.page_size = 0
      params.top_level_only = false
      if (dateRange.start) params.start_date = dateRange.start
      if (dateRange.end) params.end_date = dateRange.end
    } else if (viewMode === 'daily') {
      params.page_size = 0
      params.top_level_only = false
      const start = new Date(dailyDate)
      start.setHours(0, 0, 0, 0)
      const end = new Date(start)
      end.setDate(end.getDate() + 1)
      params.start_date = start.toISOString()
      params.end_date = end.toISOString()
    } else {
      // 목록(grid): 그룹 자식까지 받아 멤버를 개별 행으로 표시(부모 행은 클라이언트에서 필터).
      params.top_level_only = false
      params.page_size = pageSize
      if (dateFrom) params.broadcast_date_from = dateFrom
      if (dateTo) params.broadcast_date_to = dateTo
      if (filterRatingId) params.rating_id = filterRatingId
      if (filterBroadcastType) params.broadcast_type = filterBroadcastType
    }
    if (channelId && viewMode !== 'daily') params.channel_id = channelId
    if (activeTab === 'published') params.is_published = true
    loadSchedules(params, append)
  }, [viewMode, channelId, dateRange, dailyDate, pageSize, loadSchedules, dateFrom, dateTo, filterRatingId, filterBroadcastType, activeTab])

  const handleLoadMore = useCallback(() => {
    reload(page + 1, true)
  }, [reload, page])

  useEffect(() => {
    reload(1)
  }, [reload])

  const handleCreate = () => {
    setEditSchedule(null)
    setDefaultDate('')
    setDefaultStartTime('')
    setDefaultEndTime('')
    setFormOpen(true)
  }

  const handleEdit = (s) => {
    setEditSchedule(s)
    setFormOpen(true)
  }

  const handleFormSubmit = async (data) => {
    if (editSchedule) {
      await updateSchedule(editSchedule.id, data)
    } else {
      await createSchedule(data)
    }
    setSelectedIds(new Set())
    reload(1)
  }

  const handleDeleteClick = (s) => {
    setDeleteTarget(s)
    setConfirmOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (deleteTarget) {
      try {
        await deleteSchedule(deleteTarget.id)
        reload(1)
      } catch { /* useSchedules handles errors */ }
    }
    setConfirmOpen(false)
    setDeleteTarget(null)
  }

  const handleCalendarEventClick = (schedule) => {
    handleEdit(schedule)
  }

  const handleCalendarDateSelect = (startStr, endStr) => {
    setEditSchedule(null)
    const startD = new Date(startStr)
    const endD = new Date(endStr)
    const toKST = (d) => new Date(d.getTime() + 9 * 60 * 60000)
    const kstStart = toKST(startD)
    const kstEnd = toKST(endD)
    const pad = (n) => String(n).padStart(2, '0')
    setDefaultDate(kstStart.toISOString().slice(0, 10))
    setDefaultStartTime(`${pad(kstStart.getUTCHours())}:${pad(kstStart.getUTCMinutes())}`)
    setDefaultEndTime(`${pad(kstEnd.getUTCHours())}:${pad(kstEnd.getUTCMinutes())}`)
    setFormOpen(true)
  }

  const handleDatesChange = (start, end) => {
    setDateRange({ start, end })
  }

  const handleDailyDateChange = (_startISO, _endISO, newDate) => {
    setDailyDate(newDate)
  }

  const handleDailySlotClick = (slotChannelId, clickedTime) => {
    setEditSchedule(null)
    const toKST = (d) => new Date(d.getTime() + 9 * 60 * 60000)
    const kstStart = toKST(clickedTime)
    const kstEnd = toKST(new Date(clickedTime.getTime() + 60 * 60000))
    const pad = (n) => String(n).padStart(2, '0')
    setDefaultDate(kstStart.toISOString().slice(0, 10))
    setDefaultStartTime(`${pad(kstStart.getUTCHours())}:${pad(kstStart.getUTCMinutes())}`)
    setDefaultEndTime(`${pad(kstEnd.getUTCHours())}:${pad(kstEnd.getUTCMinutes())}`)
    setChannelId(String(slotChannelId))
    setFormOpen(true)
  }

  const handleSelectionToggle = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // 모달 없이 즉시 그룹화: 선택된 미그룹 행들을 묶어 그룹 부모 생성.
  // 이름은 "{제일 앞 스케줄명} 외 {X}건", 나머지 속성은 제일 앞 행을 따른다.
  const handleCreateGroup = async () => {
    // 목록 순서상 제일 앞 행이 first 가 되도록 gridSchedules(=schedules에서 is_group 제외) 순서 기준.
    const selected = schedules.filter(s => selectedIds.has(s.id) && !s.parent_id && !s.is_group)
    if (selected.length < 2) return
    const first = selected[0]

    const payload = {
      channel_id: first.channel_id,
      program_name: `${first.program_name} 외 ${selected.length - 1}건`,
      broadcast_date: first.broadcast_date,
      start_time: first.start_time,
      is_end_undetermined: !!first.is_end_undetermined,
      worker_count: first.worker_count ?? 1,
      is_group: true,
      child_ids: selected.map(s => s.id),
    }
    if (!first.is_end_undetermined && first.end_time) payload.end_time = first.end_time
    if (first.rating_id) payload.rating_id = first.rating_id
    if (first.sub_rating_id) payload.sub_rating_id = first.sub_rating_id
    if (first.request_type) payload.request_type = first.request_type
    if (first.application_grade) payload.application_grade = first.application_grade
    if (first.broadcast_type) payload.broadcast_type = first.broadcast_type

    try {
      await createSchedule(payload)
      setSelectedIds(new Set())
      reload(1)
    } catch {
      alert('그룹 생성 중 오류가 발생했습니다.')
    }
  }

  // 선택된 그룹 멤버들이 속한 그룹을 모두 해제.
  const handleUngroupSelected = async () => {
    const parentIds = [...new Set(
      schedules.filter(s => selectedIds.has(s.id) && s.parent_id).map(s => s.parent_id),
    )]
    if (parentIds.length === 0) return
    try {
      await Promise.all(parentIds.map(pid => ungroupSchedule(pid)))
      setSelectedIds(new Set())
      reload(1)
    } catch {
      alert('그룹 해제 중 오류가 발생했습니다.')
    }
  }

  // 발행/발행취소: 선택 행이 그룹 멤버면 부모(그룹)까지 포함해 서버 cascade 로 그룹 단위 토글.
  // (사용자 [스케줄 신청] 화면은 발행된 부모 그룹 row 를 노출하므로 일관성 유지)
  const publishIdsWithParents = () => {
    const ids = new Set(selectedIds)
    for (const s of schedules) {
      if (selectedIds.has(s.id) && s.parent_id) ids.add(s.parent_id)
    }
    return [...ids]
  }

  const handleBatchPublish = async () => {
    await batchPublish(publishIdsWithParents(), true)
    setSelectedIds(new Set())
    reload(1)
  }
  const handleBatchUnpublish = async () => {
    await batchPublish(publishIdsWithParents(), false)
    setSelectedIds(new Set())
    reload(1)
  }

  const handleNotifySettingsChange = async () => {
    if (!window.confirm('모든 채널(agent)에 설정 변경 알림을 보냅니다.\n(편성 + 프롬프트 동시 갱신)\n계속하시겠습니까?')) return
    try {
      const r = await notifySettingsChange()
      if (r.failed === 0) {
        alert(`설정 변경 알림 전송 완료 (${r.sent}/${r.total})`)
      } else {
        const detail = r.failures.map(f => `${f.code}: ${f.error}`).join('\n')
        alert(`설정 변경 알림 전송 완료 (성공 ${r.sent}/${r.total})\n\n실패 채널:\n${detail}`)
      }
    } catch (err) {
      alert(`설정 변경 알림 전송 실패: ${err.message}`)
    }
  }

  const gradeMap = useMemo(() => new Map(applicationGrades.map(g => [g.code_value, g.code_label])), [applicationGrades])
  const broadcastTypeMap = useMemo(() => new Map(broadcastTypes.map(t => [t.code_value, t.code_label])), [broadcastTypes])

  const subRatingsMap = useMemo(() => {
    const map = new Map()
    ratingsTree.forEach(r => {
      if (r.children && r.children.length > 0) {
        map.set(r.id, r.children)
      }
    })
    return map
  }, [ratingsTree])

  // 인라인 select 용 옵션 목록(정규화: [{ value, label }])
  const channelOptions = useMemo(() => channels.map(c => ({ value: c.id, label: c.name })), [channels])
  const ratingOptions = useMemo(() => rootRatings.map(r => ({ value: r.id, label: r.label })), [rootRatings])
  const gradeOptions = useMemo(() => applicationGrades.map(g => ({ value: g.code_value, label: g.code_label })), [applicationGrades])
  // 신청등급은 '혼합(MIXED)' 선택지를 추가로 제공(모달과 동일).
  const applicationGradeOptions = useMemo(() => [...gradeOptions, { value: 'MIXED', label: '혼합' }], [gradeOptions])
  const broadcastTypeOptions = useMemo(() => broadcastTypes.map(t => ({ value: t.code_value, label: t.code_label })), [broadcastTypes])
  const promptSetOptions = useMemo(() => promptSets.map(s => ({ value: s.id, label: s.name })), [promptSets])

  // 행의 현재 표시값: pending 변경분이 있으면 그것을, 없으면 원본값을 반환.
  const effective = useCallback((s, field) => {
    const pending = pendingChanges[s.id]
    if (pending && pending[field] !== undefined) return pending[field]
    return s[field]
  }, [pendingChanges])

  const handleInlineChange = useCallback((scheduleId, field, value) => {
    setPendingChanges(prev => {
      const current = prev[scheduleId] || {}
      const updated = { ...current, [field]: value }
      if (field === 'rating_id') {
        updated.sub_rating_id = null
      }
      return { ...prev, [scheduleId]: updated }
    })
  }, [])

  const handleBatchSave = async () => {
    const entries = Object.entries(pendingChanges)
    if (entries.length === 0) return

    const scheduleById = new Map(schedules.map(s => [s.id, s]))
    const payloads = []
    for (const [id, changes] of entries) {
      const row = scheduleById.get(id) || {}
      // 편집 불가 필드는 안전하게 제외
      const fields = Object.keys(changes).filter(f => EDITABLE_FIELDS.includes(f))
      if (fields.length === 0) continue

      const data = {}
      for (const f of fields) {
        if (TIME_FIELDS.includes(f)) continue // 시간 계열은 아래에서 묶어 처리
        data[f] = f === 'worker_count' ? (parseInt(changes[f], 10) || 1) : changes[f]
      }

      // 시간/날짜 계열이 하나라도 변경되면 원본+변경분을 병합해 묶어서 전송(파생값 재계산)
      const timeTouched = fields.some(f => TIME_FIELDS.includes(f))
      if (timeTouched) {
        const get = (f) => (changes[f] !== undefined ? changes[f] : row[f])
        const isEndUndet = !!get('is_end_undetermined')
        const startTime = get('start_time')
        const broadcastDate = get('broadcast_date')
        const endTime = isEndUndet ? '' : get('end_time')

        if (!validateBroadcastTime(startTime)) {
          showToast(`"${row.program_name || id}" 의 시작 시간 형식이 올바르지 않습니다 (HH:MM)`, 'error') ; return
        }
        if (!isEndUndet) {
          if (!validateBroadcastTime(endTime)) {
            showToast(`"${row.program_name || id}" 의 종료 시간 형식이 올바르지 않습니다 (HH:MM)`, 'error') ; return
          }
          if (endTime <= startTime) {
            showToast(`"${row.program_name || id}" 의 종료 시간은 시작 시간 이후여야 합니다`, 'error') ; return
          }
        }

        data.broadcast_date = broadcastDate
        data.start_time = startTime
        data.is_end_undetermined = isEndUndet
        if (isEndUndet) data.end_time = null
        else data.end_time = endTime
      }

      payloads.push([id, data])
    }

    if (payloads.length === 0) { setPendingChanges({}); return }

    try {
      await Promise.all(payloads.map(([id, data]) => updateSchedule(id, data)))
      setPendingChanges({})
      reload(1)
      showToast(`${payloads.length}건의 변경사항이 적용되었습니다.`, 'success')
    } catch {
      showToast('변경사항 적용에 실패했습니다. 다시 시도해 주세요.', 'error')
    }
  }

  // 목록/캘린더/일간 공통: 그룹 부모(is_group) 행은 숨기고 멤버를 개별 행으로 표시.
  const gridSchedules = useMemo(() => {
    return schedules.filter(s => !s.is_group)
  }, [schedules])
  const calendarSchedules = gridSchedules

  // 그룹(parent_id) 등장 순서대로 식별 색 부여.
  const groupColorMap = useMemo(() => buildGroupColorMap(gridSchedules), [gridSchedules])

  // 선택 현황: 미그룹 선택 수 / 선택에 포함된 그룹(parent_id) 수
  const selection = useMemo(() => {
    let ungroupedCount = 0
    const parentIds = new Set()
    for (const s of schedules) {
      if (!selectedIds.has(s.id)) continue
      if (s.parent_id) parentIds.add(s.parent_id)
      else if (!s.is_group) ungroupedCount++
    }
    return { ungroupedCount, groupCount: parentIds.size }
  }, [schedules, selectedIds])

  const gridColumns = useMemo(() => {
    const cols = []

    // 그룹 식별 색 띠 (맨 앞, pinned)
    cols.push({
      id: 'group_indicator',
      header: '',
      size: 8,
      meta: { pinned: 'left' },
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const color = row.original.parent_id ? groupColorMap.get(row.original.parent_id) : null
        return color ? <div className="group-color-bar" style={{ background: color }} title="같은 그룹" /> : null
      },
    })

    // 체크박스 컬럼
    cols.push({
      id: 'selection',
      header: '',
      size: 40,
      meta: { pinned: 'left' },
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const s = row.original
        return (
          <input
            type="checkbox"
            checked={selectedIds.has(s.id)}
            onChange={() => handleSelectionToggle(s.id)}
            onClick={(e) => e.stopPropagation()}
          />
        )
      },
    })

    cols.push(
      {
        accessorKey: 'is_published',
        header: '발행',
        size: 80,
        meta: { pinned: 'left' },
        cell: ({ getValue }) => getValue()
          ? <span className="publish-badge published">발행</span>
          : <span className="publish-badge unpublished">미발행</span>,
      },
      {
        accessorKey: 'broadcast_date',
        header: '방송일',
        size: 130,
        meta: { pinned: 'left' },
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('broadcast_date', s)) return s.broadcast_date || '-'
          return (
            <CellDate
              value={effective(s, 'broadcast_date') ?? ''}
              changed={pendingChanges[s.id]?.broadcast_date !== undefined}
              onChange={(v) => handleInlineChange(s.id, 'broadcast_date', v)}
            />
          )
        },
      },
      {
        id: 'day_of_week',
        header: '요일',
        size: 50,
        meta: { pinned: 'left' },
        accessorFn: (row) => row.broadcast_date ? DAY_LABELS[new Date(row.broadcast_date + 'T00:00:00').getDay()] : '-',
      },
      {
        accessorKey: 'start_time',
        header: '시작',
        size: 70,
        meta: { pinned: 'left' },
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('start_time', s)) return s.start_time || '-'
          return (
            <CellTime
              value={effective(s, 'start_time') ?? ''}
              changed={pendingChanges[s.id]?.start_time !== undefined}
              onChange={(v) => handleInlineChange(s.id, 'start_time', v)}
            />
          )
        },
      },
      {
        accessorKey: 'end_time',
        header: '종료',
        size: 70,
        meta: { pinned: 'left' },
        cell: ({ row }) => {
          const s = row.original
          if (s.is_group) return s.end_time || '-'
          const undet = !!effective(s, 'is_end_undetermined')
          return (
            <CellTime
              value={undet ? '' : (effective(s, 'end_time') ?? '')}
              changed={pendingChanges[s.id]?.end_time !== undefined}
              disabled={undet}
              onChange={(v) => handleInlineChange(s.id, 'end_time', v)}
            />
          )
        },
      },
      {
        accessorKey: 'duration_minutes',
        header: '길이(분)',
        size: 80,
        meta: { pinned: 'left' },
        cell: ({ getValue }) => getValue() != null ? getValue() + '분' : '-',
      },
      {
        accessorKey: 'channel_name',
        header: '채널',
        size: 120,
        meta: { pinned: 'left' },
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('channel_id', s)) return s.channel_name || '-'
          return (
            <CellSelect
              value={effective(s, 'channel_id') ?? ''}
              changed={pendingChanges[s.id]?.channel_id !== undefined}
              options={channelOptions}
              placeholder="채널 선택"
              onChange={(v) => handleInlineChange(s.id, 'channel_id', v)}
            />
          )
        },
      },
      {
        accessorKey: 'program_name',
        header: '프로그램명',
        size: 220,
        meta: { pinned: 'left' },
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('program_name', s)) {
            return <div className="program-name-cell">{s.program_name || '-'}</div>
          }
          return (
            <CellText
              value={effective(s, 'program_name') ?? ''}
              changed={pendingChanges[s.id]?.program_name !== undefined}
              onChange={(v) => handleInlineChange(s.id, 'program_name', v)}
            />
          )
        },
      },
      {
        accessorKey: 'program_master_name',
        header: '매핑 프로그램',
        size: 140,
        cell: ({ getValue }) => getValue() || <span style={STYLE_TERTIARY}>미매핑</span>,
      },
      {
        accessorKey: 'broadcast_type',
        header: '방송형태',
        size: 120,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('broadcast_type', s)) return s.broadcast_type ? (broadcastTypeMap.get(s.broadcast_type) || s.broadcast_type) : '-'
          return (
            <CellSelect
              value={effective(s, 'broadcast_type') ?? ''}
              changed={pendingChanges[s.id]?.broadcast_type !== undefined}
              options={broadcastTypeOptions}
              onChange={(v) => handleInlineChange(s.id, 'broadcast_type', v)}
            />
          )
        },
      },
      {
        accessorKey: 'is_end_undetermined',
        header: '종료미정',
        size: 70,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('is_end_undetermined', s)) return s.is_end_undetermined ? '미정' : '-'
          return (
            <CellCheckbox
              checked={!!effective(s, 'is_end_undetermined')}
              changed={pendingChanges[s.id]?.is_end_undetermined !== undefined}
              onChange={(v) => handleInlineChange(s.id, 'is_end_undetermined', v)}
            />
          )
        },
      },
      {
        accessorKey: 'rating_label',
        header: '방송등급',
        size: 120,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('rating_id', s)) return s.rating_label || '-'
          return (
            <CellSelect
              value={effective(s, 'rating_id') ?? ''}
              changed={pendingChanges[s.id]?.rating_id !== undefined}
              options={ratingOptions}
              onChange={(v) => handleInlineChange(s.id, 'rating_id', v)}
            />
          )
        },
      },
      {
        accessorKey: 'sub_rating_label',
        header: '세부등급',
        size: 120,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('sub_rating_id', s)) return s.sub_rating_label || '-'
          const currentRatingId = effective(s, 'rating_id')
          const subs = currentRatingId ? (subRatingsMap.get(currentRatingId) || []) : []
          return (
            <CellSelect
              value={effective(s, 'sub_rating_id') ?? ''}
              changed={pendingChanges[s.id]?.sub_rating_id !== undefined}
              options={subs.map(r => ({ value: r.id, label: r.label }))}
              disabled={subs.length === 0}
              onChange={(v) => handleInlineChange(s.id, 'sub_rating_id', v)}
            />
          )
        },
      },
      {
        accessorKey: 'request_type',
        header: '신청유형',
        size: 120,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('request_type', s)) return s.request_type ? (gradeMap.get(s.request_type) || s.request_type) : '-'
          return (
            <CellSelect
              value={effective(s, 'request_type') ?? ''}
              changed={pendingChanges[s.id]?.request_type !== undefined}
              options={gradeOptions}
              onChange={(v) => handleInlineChange(s.id, 'request_type', v)}
            />
          )
        },
      },
      {
        accessorKey: 'per_minute_rate',
        header: '분당단가',
        size: 100,
        cell: ({ row }) => {
          const s = row.original
          if (s.is_group) return '-'
          if (s.per_minute_rate == null) return '-'
          return s.per_minute_rate.toLocaleString('ko-KR') + '원'
        },
      },
      {
        accessorKey: 'surcharge_rates',
        header: '할증비율',
        size: 80,
        cell: ({ row }) => {
          const s = row.original
          if (s.is_group) return '-'
          if (s.per_minute_rate == null) return '-'
          return s.surcharge_rates || '-'
        },
      },
      {
        accessorKey: 'surcharge_amount',
        header: '할증금액',
        size: 100,
        cell: ({ row }) => {
          const s = row.original
          if (s.is_group) return '-'
          if (s.per_minute_rate == null) return '-'
          return s.surcharge_amount != null ? s.surcharge_amount.toLocaleString('ko-KR') + '원' : '-'
        },
      },
      {
        accessorKey: 'total_amount',
        header: '최종금액',
        size: 100,
        cell: ({ row }) => {
          const s = row.original
          if (s.is_group) {
            if (s.group_total_amount != null) {
              return s.group_total_amount.toLocaleString('ko-KR') + '원'
            }
            return '-'
          }
          if (s.per_minute_rate == null) return '-'
          return s.total_amount != null ? s.total_amount.toLocaleString('ko-KR') + '원' : '-'
        },
      },
      {
        accessorKey: 'worker_count',
        header: '인원',
        size: 60,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('worker_count', s)) return s.worker_count ?? '-'
          return (
            <CellNumber
              value={effective(s, 'worker_count') ?? ''}
              changed={pendingChanges[s.id]?.worker_count !== undefined}
              min={1}
              onChange={(v) => handleInlineChange(s.id, 'worker_count', v)}
            />
          )
        },
      },
      {
        accessorKey: 'application_grade',
        header: '신청등급',
        size: 120,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('application_grade', s)) {
            const v = s.application_grade
            if (!v) return '-'
            if (v === 'MIXED') return '혼합'
            return gradeMap.get(v) || v
          }
          return (
            <CellSelect
              value={effective(s, 'application_grade') ?? ''}
              changed={pendingChanges[s.id]?.application_grade !== undefined}
              options={applicationGradeOptions}
              onChange={(v) => handleInlineChange(s.id, 'application_grade', v)}
            />
          )
        },
      },
      {
        accessorKey: 'status_code',
        header: '상태',
        size: 90,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('status_code', s)) {
            const status = s.status_code
            return (
              <span className={`status-badge status-${status}`}>
                {STATUS_LABELS[status] || status}
              </span>
            )
          }
          return (
            <CellSelect
              value={effective(s, 'status_code') ?? ''}
              changed={pendingChanges[s.id]?.status_code !== undefined}
              options={STATUS_OPTIONS}
              allowEmpty={false}
              onChange={(v) => handleInlineChange(s.id, 'status_code', v)}
            />
          )
        },
      },
      {
        accessorKey: 'prompt_set_id',
        header: '프롬프트셋',
        size: 140,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('prompt_set_id', s)) return s.prompt_set_name || '-'
          return (
            <CellSelect
              value={effective(s, 'prompt_set_id') ?? ''}
              changed={pendingChanges[s.id]?.prompt_set_id !== undefined}
              options={promptSetOptions}
              placeholder="(미지정)"
              onChange={(v) => handleInlineChange(s.id, 'prompt_set_id', v)}
            />
          )
        },
      },
      {
        accessorKey: 'description',
        header: '설명',
        size: 200,
        cell: ({ row }) => {
          const s = row.original
          if (!isFieldEditable('description', s)) return s.description || '-'
          return (
            <CellText
              value={effective(s, 'description') ?? ''}
              changed={pendingChanges[s.id]?.description !== undefined}
              onChange={(v) => handleInlineChange(s.id, 'description', v)}
            />
          )
        },
      },
      {
        id: 'assignment_status',
        header: '배정',
        size: 120,
        cell: ({ row }) => {
          const s = row.original
          if (s.is_group) return '-'
          const count = s.assigned_count || 0
          const total = s.worker_count || 1
          const full = count >= total
          return (
            <span className={`assign-badge ${full ? 'full' : 'partial'}`}>
              {count}/{total}명
            </span>
          )
        },
      },
      {
        id: 'actions',
        header: '작업',
        size: 140,
        meta: { className: 'cell-actions' },
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const s = row.original
          return (
            <>
              {s.is_published && (
                <button className="btn-icon" title="배정" onClick={(e) => { e.stopPropagation(); setAssignTarget(s); setAssignOpen(true) }}>배정</button>
              )}
              <button className="btn-icon btn-icon-danger" title="삭제" onClick={(e) => { e.stopPropagation(); handleDeleteClick(s) }}>삭제</button>
            </>
          )
        },
      },
    )

    return cols
  }, [selectedIds, gradeMap, broadcastTypeMap, groupColorMap, pendingChanges, handleInlineChange, effective, subRatingsMap, channelOptions, ratingOptions, gradeOptions, applicationGradeOptions, broadcastTypeOptions, promptSetOptions])

  const getRowClassName = useCallback((row) => {
    if (row.parent_id) return 'row-grouped'
    return ''
  }, [])

  return (
    <div className="schedule-mgmt">
      <header className="schedule-mgmt-header">
        <h1>편성표 관리</h1>
      </header>

      <div className="schedule-tabs">
        <button className={`schedule-tab${activeTab === 'all' ? ' active' : ''}`}
          onClick={() => setActiveTab('all')}>전체 스케쥴</button>
        <button className={`schedule-tab${activeTab === 'published' ? ' active' : ''}`}
          onClick={() => setActiveTab('published')}>발행 스케쥴</button>
      </div>

      <div className="schedule-toolbar">
        <select
          className="filter-select"
          value={channelId}
          onChange={(e) => setChannelId(e.target.value)}
        >
          <option value="">전체 채널</option>
          {channels.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>

        <div className="view-toggle">
          <button
            className={`toggle-btn${viewMode === 'grid' ? ' active' : ''}`}
            onClick={() => setViewMode('grid')}
          >
            목록
          </button>
          <button
            className={`toggle-btn${viewMode === 'calendar' ? ' active' : ''}`}
            onClick={() => setViewMode('calendar')}
          >
            캘린더
          </button>
          <button
            className={`toggle-btn${viewMode === 'daily' ? ' active' : ''}`}
            onClick={() => setViewMode('daily')}
          >
            일간
          </button>
        </div>

        {viewMode === 'grid' && (
          <>
            <div className="filter-group">
              <label>방송일</label>
              <div className="date-range">
                <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
                <span>~</span>
                <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
            </div>
            <div className="filter-group">
              <label>방송등급</label>
              <select value={filterRatingId} onChange={(e) => setFilterRatingId(e.target.value)}>
                <option value="">전체</option>
                {rootRatings.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </div>
            <div className="filter-group">
              <label>방송형태</label>
              <select value={filterBroadcastType} onChange={(e) => setFilterBroadcastType(e.target.value)}>
                <option value="">전체</option>
                {broadcastTypes.map((t) => (
                  <option key={t.code_value} value={t.code_value}>{t.code_label}</option>
                ))}
              </select>
            </div>
          </>
        )}

        <div className="toolbar-actions">
          {viewMode === 'grid' && selectedIds.size >= 1 && (
            <>
              <button className="btn btn-primary btn-sm" onClick={handleBatchPublish}>발행 ({selectedIds.size})</button>
              <button className="btn btn-sm" onClick={handleBatchUnpublish}>발행취소 ({selectedIds.size})</button>
            </>
          )}
          {viewMode === 'grid' && selection.ungroupedCount >= 2 && selection.groupCount === 0 && (
            <button className="btn btn-primary btn-sm" onClick={handleCreateGroup}>
              그룹 만들기 ({selection.ungroupedCount})
            </button>
          )}
          {viewMode === 'grid' && selection.groupCount >= 1 && selection.ungroupedCount === 0 && (
            <button className="btn btn-sm" onClick={handleUngroupSelected}>
              그룹 해제 ({selection.groupCount})
            </button>
          )}
          {Object.keys(pendingChanges).length > 0 && (
            <button className="btn btn-primary btn-sm btn-apply-changes" onClick={handleBatchSave}>
              적용 ({Object.keys(pendingChanges).length})
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={handleCreate}>편성 추가</button>
          <button className="btn btn-sm" onClick={() => setUploadOpen(true)}>편성표 업로드</button>
          <button className="btn btn-sm" onClick={handleNotifySettingsChange} title="모든 채널 agent 에 편성 + 프롬프트 갱신 알림">설정 변경 알림</button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {viewMode === 'grid' ? (
        <DataTable
          columns={gridColumns}
          data={gridSchedules}
          loading={loading}
          emptyMessage="등록된 편성이 없습니다."
          tableClassName="schedule-table"
          infiniteScroll
          hasMore={hasMore}
          onLoadMore={handleLoadMore}
          getRowClassName={getRowClassName}
        />
      ) : viewMode === 'daily' ? (
        <ScheduleDailyTimeline
          channels={channels}
          schedules={calendarSchedules}
          selectedDate={dailyDate}
          onDateChange={handleDailyDateChange}
          onEventClick={handleCalendarEventClick}
          onSlotClick={handleDailySlotClick}
        />
      ) : (
        <ScheduleCalendar
          schedules={calendarSchedules}
          onEventClick={handleCalendarEventClick}
          onDateSelect={handleCalendarDateSelect}
          onDatesChange={handleDatesChange}
        />
      )}

      <ScheduleFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleFormSubmit}
        schedule={editSchedule}
        channels={channels}
        requestTypes={requestTypes}
        applicationGrades={applicationGrades}
        broadcastTypes={broadcastTypes}
        defaultChannelId={channelId}
        defaultDate={defaultDate}
        defaultStartTime={defaultStartTime}
        defaultEndTime={defaultEndTime}
      />

      <ConfirmModal
        isOpen={confirmOpen}
        title="편성 삭제"
        message={deleteTarget ? `"${deleteTarget.program_name}" 편성을 삭제하시겠습니까?${deleteTarget.is_group ? ' (그룹 해제 후 삭제됩니다)' : ''}` : ''}
        onConfirm={handleDeleteConfirm}
        onCancel={() => { setConfirmOpen(false); setDeleteTarget(null) }}
      />

      <ScheduleUploadModal
        isOpen={uploadOpen}
        channels={channels}
        onClose={() => setUploadOpen(false)}
      />

      <WorkerAssignModal
        isOpen={assignOpen}
        schedule={assignTarget}
        onClose={(changed) => {
          setAssignOpen(false)
          setAssignTarget(null)
          if (changed) reload(1)
        }}
      />
    </div>
  )
}

export default ScheduleManagementPage
