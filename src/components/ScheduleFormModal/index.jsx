import { useState, useEffect, useCallback } from 'react'
import { fetchRootRatings, fetchSubRatings, fetchPromptSets, fetchAllPrograms } from '../../services/adminApi'
import { formatTimeInput, validateBroadcastTime, utcToBroadcastTime } from '../../utils/broadcastTime'
import { matchProgram } from '../../utils/programMatch'
import './styles.css'

const STATUS_OPTIONS = [
  { value: 'scheduled', label: '예정' },
  { value: 'on_air', label: '방송중' },
  { value: 'completed', label: '완료' },
  { value: 'cancelled', label: '취소' },
]

function ScheduleFormModal({ isOpen, onClose, onSubmit, schedule, channels, requestTypes = [], applicationGrades = [], broadcastTypes = [], defaultChannelId, defaultDate, defaultStartTime, defaultEndTime, defaultRatingId, defaultSubRatingId, defaultRequestType, defaultApplicationGrade, defaultBroadcastType, defaultWorkerCount }) {
  const isEdit = !!schedule
  const [form, setForm] = useState({
    channel_id: '',
    program_name: '',
    program_id: '',
    broadcast_date: '',
    start_time: '',
    end_time: '',
    rating_code: '',
    rating_id: '',
    sub_rating_id: '',
    request_type: '',
    application_grade: '',
    broadcast_type: '',
    worker_count: 1,
    is_end_undetermined: false,
    status_code: 'scheduled',
    description: '',
    prompt_set_id: '',
  })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [rootRatings, setRootRatings] = useState([])
  const [subRatings, setSubRatings] = useState([])
  const [promptSets, setPromptSets] = useState([])
  const [programs, setPrograms] = useState([])
  // 사용자가 매핑을 수동 변경했는지 — true면 프로그램명 입력 시 자동매핑이 덮어쓰지 않음.
  const [programIdTouched, setProgramIdTouched] = useState(false)

  // 1depth 등급 로드 + prompt set + 전체 프로그램(자동매핑용) 로드
  useEffect(() => {
    if (isOpen) {
      fetchRootRatings()
        .then((data) => setRootRatings(data))
        .catch(() => setRootRatings([]))
      fetchPromptSets()
        .then((res) => setPromptSets(Array.isArray(res?.sets) ? res.sets : []))
        .catch(() => setPromptSets([]))
      fetchAllPrograms()
        .then((data) => setPrograms(Array.isArray(data) ? data : []))
        .catch(() => setPrograms([]))
    }
  }, [isOpen])

  // 1depth 선택 시 2depth 로드
  const loadSubRatings = useCallback(async (parentId) => {
    if (!parentId) {
      setSubRatings([])
      return
    }
    try {
      const data = await fetchSubRatings(parentId)
      setSubRatings(data)
    } catch {
      setSubRatings([])
    }
  }, [])

  useEffect(() => {
    if (isOpen) {
      if (schedule) {
        let dateFields
        if (schedule.broadcast_date && schedule.start_time && schedule.end_time) {
          dateFields = {
            broadcast_date: schedule.broadcast_date,
            start_time: schedule.start_time,
            end_time: schedule.end_time,
          }
        } else {
          dateFields = utcToBroadcastTime(schedule.scheduled_start_at, schedule.scheduled_end_at)
        }
        setForm({
          channel_id: schedule.channel_id || '',
          program_name: schedule.program_name || '',
          program_id: schedule.program_id || '',
          ...dateFields,
          rating_code: schedule.rating_code || '',
          rating_id: schedule.rating_id || '',
          sub_rating_id: schedule.sub_rating_id || '',
          request_type: schedule.request_type || '',
          application_grade: schedule.application_grade || '',
          broadcast_type: schedule.broadcast_type || '',
          worker_count: schedule.worker_count ?? 1,
          is_end_undetermined: schedule.is_end_undetermined ?? false,
          status_code: schedule.status_code || 'scheduled',
          description: schedule.description || '',
          prompt_set_id: schedule.prompt_set_id || '',
        })
        if (schedule.rating_id) {
          loadSubRatings(schedule.rating_id)
        }
      } else {
        const initRatingId = defaultRatingId || ''
        setForm({
          channel_id: defaultChannelId || '',
          program_name: '',
          program_id: '',
          broadcast_date: defaultDate || '',
          start_time: defaultStartTime || '',
          end_time: defaultEndTime || '',
          rating_code: '',
          rating_id: initRatingId,
          sub_rating_id: defaultSubRatingId || '',
          request_type: defaultRequestType || '',
          application_grade: defaultApplicationGrade || '',
          broadcast_type: defaultBroadcastType || '',
          worker_count: defaultWorkerCount ?? 1,
          is_end_undetermined: false,
          status_code: 'scheduled',
          description: '',
          prompt_set_id: '',
        })
        if (initRatingId) {
          loadSubRatings(initRatingId)
        } else {
          setSubRatings([])
        }
      }
      setError('')
      setProgramIdTouched(false)
    }
  }, [isOpen, schedule, defaultChannelId, defaultDate, defaultStartTime, defaultEndTime, defaultRatingId, defaultSubRatingId, defaultRequestType, defaultApplicationGrade, defaultBroadcastType, defaultWorkerCount, loadSubRatings])

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target
    if (type === 'checkbox') {
      setForm((prev) => {
        const next = { ...prev, [name]: checked }
        if (name === 'is_end_undetermined' && checked) {
          next.end_time = ''
        }
        return next
      })
      return
    }
    setForm((prev) => ({ ...prev, [name]: value }))

    if (name === 'rating_id') {
      setForm((prev) => ({ ...prev, rating_id: value, sub_rating_id: '' }))
      loadSubRatings(value)
    }
  }

  const handleTimeChange = (e) => {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: formatTimeInput(value) }))
  }

  // 프로그램명 입력 시 자동 매핑(수동 변경 전까지). program_id 갱신.
  const handleProgramNameChange = (e) => {
    const value = e.target.value
    setForm((prev) => {
      const next = { ...prev, program_name: value }
      if (!programIdTouched) {
        next.program_id = matchProgram(value, programs)?.id || ''
      }
      return next
    })
  }

  // 필드를 벗어날 때 다시 매핑(프로그램 목록 비동기 로드 후에도 확실히 반영).
  const handleProgramNameBlur = () => {
    if (programIdTouched) return
    const matched = matchProgram(form.program_name, programs)
    setForm((prev) => ({ ...prev, program_id: matched?.id || '' }))
  }

  const handleProgramIdChange = (e) => {
    const value = e.target.value
    setForm((prev) => ({ ...prev, program_id: value }))
    setProgramIdTouched(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!validateBroadcastTime(form.start_time)) {
      setError('시작 시간 형식이 올바르지 않습니다 (HH:MM, 00:00~28:59)')
      return
    }
    if (!form.is_end_undetermined) {
      if (!validateBroadcastTime(form.end_time)) {
        setError('종료 시간 형식이 올바르지 않습니다 (HH:MM, 00:00~28:59)')
        return
      }
      if (form.end_time <= form.start_time) {
        setError('종료 시간은 시작 시간 이후여야 합니다')
        return
      }
    }

    setLoading(true)
    try {
      const data = {
        channel_id: form.channel_id,
        program_name: form.program_name,
        broadcast_date: form.broadcast_date,
        start_time: form.start_time,
        worker_count: parseInt(form.worker_count, 10) || 1,
        is_end_undetermined: form.is_end_undetermined,
      }
      if (!form.is_end_undetermined) {
        data.end_time = form.end_time
      }
      if (form.rating_id) data.rating_id = form.rating_id
      if (form.sub_rating_id) data.sub_rating_id = form.sub_rating_id
      if (form.rating_code) data.rating_code = form.rating_code
      if (form.request_type) data.request_type = form.request_type
      if (form.application_grade) data.application_grade = form.application_grade
      if (form.broadcast_type) data.broadcast_type = form.broadcast_type
      if (form.description) data.description = form.description
      // 항상 보내서 "(미지정)" 으로 선택 시 서버에서 null 로 풀리도록.
      data.prompt_set_id = form.prompt_set_id || null
      // 매핑된 프로그램 FK(없으면 null). 항상 전송하여 서버가 명시값을 사용.
      data.program_id = form.program_id || null
      if (isEdit && form.status_code !== schedule.status_code) {
        data.status_code = form.status_code
      }
      await onSubmit(data)
      onClose()
    } catch (err) {
      setError(err.message || '저장에 실패했습니다')
    } finally {
      setLoading(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal-card schedule-form-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <h3 className="modal-title">{isEdit ? '편성 수정' : '편성 추가'}</h3>

        {error && <div className="form-error">{error}</div>}

        <div className="form-field">
          <label>채널</label>
          <select name="channel_id" value={form.channel_id} onChange={handleChange} required>
            <option value="">선택하세요</option>
            {channels.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label>프로그램명</label>
          <input name="program_name" value={form.program_name} onChange={handleProgramNameChange} onBlur={handleProgramNameBlur} required autoFocus />
          <div className="program-map-row">
            {form.program_id ? (
              <span className="program-map-badge matched">
                ✓ 프로그램 '{programs.find((p) => p.id === form.program_id)?.name || '프로그램'}' 자동 식별
              </span>
            ) : (
              <span className="program-map-badge none">매핑된 프로그램 없음</span>
            )}
            <select
              className="program-map-select"
              name="program_id"
              value={form.program_id}
              onChange={handleProgramIdChange}
              title="매핑 프로그램 수동 선택"
            >
              <option value="">(매핑 없음)</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-field">
            <label>방송 날짜</label>
            <input type="date" name="broadcast_date" value={form.broadcast_date} onChange={handleChange} required />
          </div>
          <div className="form-field">
            <label>시작 시간</label>
            <input
              type="text"
              name="start_time"
              value={form.start_time}
              onChange={handleTimeChange}
              placeholder="HH:MM"
              maxLength={5}
              required
            />
          </div>
          <div className="form-field">
            <label>종료 시간</label>
            <input
              type="text"
              name="end_time"
              value={form.end_time}
              onChange={handleTimeChange}
              placeholder="HH:MM"
              maxLength={5}
              required={!form.is_end_undetermined}
              disabled={form.is_end_undetermined}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="form-field">
            <label>작업인원수</label>
            <input
              type="number"
              name="worker_count"
              value={form.worker_count}
              onChange={handleChange}
              min="1"
              required
            />
          </div>
          <div className="form-field">
            <label className="checkbox-label">
              <input
                type="checkbox"
                name="is_end_undetermined"
                checked={form.is_end_undetermined}
                onChange={handleChange}
              />
              종료미정
            </label>
          </div>
        </div>

        <div className="form-row">
          <div className="form-field">
            <label>방송 등급</label>
            <select name="rating_id" value={form.rating_id} onChange={handleChange}>
              <option value="">선택 안함</option>
              {rootRatings.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label>세부 등급</label>
            <select name="sub_rating_id" value={form.sub_rating_id} onChange={handleChange} disabled={!form.rating_id || subRatings.length === 0}>
              <option value="">선택 안함</option>
              {subRatings.map((r) => (
                <option key={r.id} value={r.id}>{r.label}</option>
              ))}
            </select>
          </div>
        </div>

        {requestTypes.length > 0 && (
          <div className="form-field">
            <label>신청유형</label>
            <select name="request_type" value={form.request_type} onChange={handleChange}>
              <option value="">선택 안함</option>
              {requestTypes.map((r) => (
                <option key={r.code_value} value={r.code_value}>{r.code_label}</option>
              ))}
            </select>
          </div>
        )}

        <div className="form-field">
          <label>신청등급</label>
          <select name="application_grade" value={form.application_grade} onChange={handleChange}>
            <option value="">선택 안함</option>
            {applicationGrades.map((g) => (
              <option key={g.code_value} value={g.code_value}>{g.code_label}</option>
            ))}
            <option value="MIXED">혼합</option>
          </select>
        </div>

        {broadcastTypes.length > 0 && (
          <div className="form-field">
            <label>방송형태</label>
            <select name="broadcast_type" value={form.broadcast_type} onChange={handleChange}>
              <option value="">선택 안함</option>
              {broadcastTypes.map((t) => (
                <option key={t.code_value} value={t.code_value}>{t.code_label}</option>
              ))}
            </select>
          </div>
        )}

        {isEdit && (
          <div className="form-field">
            <label>상태</label>
            <select name="status_code" value={form.status_code} onChange={handleChange}>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        )}

        <div className="form-field">
          <label>프롬프트 셋</label>
          <select name="prompt_set_id" value={form.prompt_set_id} onChange={handleChange}>
            <option value="">(미지정)</option>
            {promptSets.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="form-field">
          <label>설명</label>
          <textarea name="description" value={form.description} onChange={handleChange} rows="3" />
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>취소</button>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? '저장 중...' : (isEdit ? '수정' : '추가')}
          </button>
        </div>
      </form>
    </div>
  )
}

export default ScheduleFormModal
