import { useCallback, useEffect, useState } from 'react'
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts'
import {
  fetchAiEvalSessions,
  fetchAiEvalSession,
  fetchAiEvalTranscript,
  fetchAiEvalStats,
  updateAiEvalSession,
  updateAiEvalRecord,
  stopAiEvalSession,
  deleteAiEvalSession,
  fetchChannels,
} from '../../services/adminApi'
import './styles.css'

const LINE_COLORS = ['#2383e2', '#1e8a4c', '#c0392b', '#6d28d9', '#d97706', '#0891b2', '#db2777', '#65a30d']
function toDateInput(d) {
  const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
function defaultRange(gran) {
  const to = new Date()
  const from = new Date()
  if (gran === 'day') from.setDate(from.getDate() - 29)
  else if (gran === 'week') from.setDate(from.getDate() - 7 * 11)
  else from.setMonth(from.getMonth() - 11)
  return { from: toDateInput(from), to: toDateInput(to) }
}

// 평가 항목 — 추가는 이 배열에 한 줄 추가하면 평가 패널·뱃지에 자동 반영.
const CATEGORIES = [
  { key: 'stt', label: 'STT 평가' },
  { key: 'category', label: '카테고리 판별' },
  { key: 'subtitle', label: '자막필요 판별' },
  { key: 'caption_broadcast', label: '폐쇄자막 송출' },
  { key: 'breaking_news', label: '긴급 속보/특보' },
  { key: 'correction', label: '자막 교정' },
]
const SVC_LABEL = Object.fromEntries(CATEGORIES.map(c => [c.key, c.label]))
const REC_PAGE_SIZE = 30

function fmtTime(v) {
  if (!v) return '-'
  const d = new Date(v)
  if (isNaN(d.getTime())) return '-'
  return d.toLocaleString('ko-KR', { hour12: false })
}
function fmtTimeUs(us) {
  if (typeof us !== 'number' || us <= 0) return '--:--:--'
  const d = new Date(us / 1000)
  const p = (n, w = 2) => String(n).padStart(w, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`
}
function avgScore(cs) {
  const vals = Object.values(cs || {}).map(v => v?.score).filter(n => typeof n === 'number')
  if (!vals.length) return null
  return { avg: vals.reduce((a, b) => a + b, 0) / vals.length, n: vals.length }
}

// 단어 단위 diff (LCS)
function tokenize(s) { return (s || '').split(/(\s+)/).filter(x => x.length) }
function wordDiff(a, b) {
  const A = tokenize(a), B = tokenize(b)
  const n = A.length, m = B.length
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out = []
  let i = 0, j = 0
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ t: 'same', v: B[j] }); i++; j++ }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ t: 'del', v: A[i] }); i++ }
    else { out.push({ t: 'ins', v: B[j] }); j++ }
  }
  while (i < n) out.push({ t: 'del', v: A[i++] })
  while (j < m) out.push({ t: 'ins', v: B[j++] })
  return out
}
function DiffText({ orig, corr }) {
  const parts = wordDiff(orig, corr)
  return (
    <span>
      {parts.map((p, idx) =>
        p.t === 'same' ? <span key={idx}>{p.v}</span>
          : p.t === 'ins' ? <ins key={idx}>{p.v}</ins>
            : <del key={idx}>{p.v}</del>,
      )}
    </span>
  )
}

// 태그 편집기 — 칩 + 입력(Enter/콤마 추가). 변경 시 onChange(newTags).
function TagEditor({ tags, suggestions, onChange }) {
  const [input, setInput] = useState('')
  const add = (raw) => {
    const t = String(raw).trim()
    if (!t) return
    if (tags.includes(t)) { setInput(''); return }
    onChange([...tags, t])
    setInput('')
  }
  const remove = (t) => onChange(tags.filter(x => x !== t))
  return (
    <div className="aiq-tags">
      {tags.map(t => (
        <span key={t} className="aiq-tag">{t}<button type="button" onClick={() => remove(t)}>×</button></span>
      ))}
      <input
        className="aiq-tag-input"
        list="aiq-tag-suggestions"
        value={input}
        placeholder="태그 추가"
        onChange={e => setInput(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(input) }
          else if (e.key === 'Backspace' && !input && tags.length) remove(tags[tags.length - 1])
        }}
        onBlur={() => add(input)}
      />
      <datalist id="aiq-tag-suggestions">
        {(suggestions || []).map(s => <option key={s} value={s} />)}
      </datalist>
    </div>
  )
}

// 균일 카드 — 고정 높이 + 더보기. STT/LLM 공통. 하단에 태그 편집.
function RecordCard({ rec, suggestions, onTagsChange }) {
  const [zoom, setZoom] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [showRaw, setShowRaw] = useState(false)
  const p = rec.payload || {}

  const isErr = rec.kind === 'llm' && (p.ok === false || (p.status != null && p.status !== 200) || p.error === true)
  const matchTxt = p.isMatch === true ? 'TRUE' : p.isMatch === false ? 'FALSE' : 'N/A'
  const matchCls = p.isMatch === true ? 'true' : p.isMatch === false ? 'false' : 'na'
  const hasPrompt = rec.kind === 'llm' && (p.system || p.user || p.response)

  return (
    <div className={`aiq-card${expanded ? ' expanded' : ''}${isErr ? ' err' : ''}`}>
      <div className="aiq-card-head">
        <span className="aiq-time">{fmtTimeUs(rec.ts_us)}</span>
        {rec.kind === 'stt'
          ? <span className="aiq-badge stt">STT(교정전)</span>
          : <span className="aiq-badge svc">{SVC_LABEL[rec.service] || rec.service}</span>}
        {rec.kind === 'llm' && rec.service !== 'correction' &&
          <span className={`aiq-badge match-${matchCls}`}>{matchTxt}</span>}
        {rec.speaker != null && rec.speaker >= 0 && <span className="aiq-badge spk">s{rec.speaker}</span>}
        {typeof p.elapsed_ms === 'number' && <span className="aiq-badge">{p.elapsed_ms}ms</span>}
        {p.status != null && <span className={`aiq-badge ${isErr ? 'fail' : 'ok'}`}>{p.status}</span>}
      </div>

      <div className="aiq-card-body">
        {rec.kind === 'stt' && (
          <div className="aiq-text">{p.text}</div>
        )}
        {rec.kind === 'llm' && rec.service === 'correction' && (
          <>
            <div className="aiq-row"><span className="aiq-lbl">원문</span><span className="aiq-orig">{p.original}</span></div>
            <div className="aiq-row"><span className="aiq-lbl">교정</span><span className="aiq-corr"><DiffText orig={p.original || ''} corr={p.corrected || ''} /></span></div>
            {p.reason && <div className="aiq-reason">{p.reason}</div>}
          </>
        )}
        {rec.kind === 'llm' && rec.service !== 'correction' && (
          <div className="aiq-vision">
            {p.image && (
              <img
                src={p.image}
                className={zoom ? 'zoom' : ''}
                onClick={() => setZoom(z => !z)}
                alt="capture"
              />
            )}
            <div className="aiq-vision-body">
              {p.reason && <div className="aiq-reason">{p.reason}</div>}
              {(p.resolution || p.resized) && (
                <div className="aiq-time">{[p.resolution, p.resized && '→ ' + p.resized].filter(Boolean).join(' ')}</div>
              )}
            </div>
          </div>
        )}

        {expanded && hasPrompt && (
          <>
            <span className="aiq-toggle-raw" onClick={() => setShowRaw(v => !v)}>
              {showRaw ? '프롬프트/응답 숨기기 ▴' : '프롬프트/응답 보기 ▾'}
            </span>
            {showRaw && (
              <div className="aiq-raw">
                {p.system && <><h4>system 프롬프트</h4><pre>{p.system}</pre></>}
                {p.user && <><h4>user 프롬프트</h4><pre>{p.user}</pre></>}
                {p.response && <><h4>응답</h4><pre>{p.response}</pre></>}
              </div>
            )}
          </>
        )}
      </div>

      <div className="aiq-card-foot">
        <button type="button" className="aiq-more" onClick={() => setExpanded(v => !v)}>
          {expanded ? '접기 ▴' : '더보기 ▾'}
        </button>
        <TagEditor
          tags={rec.tags || []}
          suggestions={suggestions}
          onChange={(t) => onTagsChange(rec.id, t)}
        />
      </div>
    </div>
  )
}

// 교정 전 — 삭제/변경된 단어를 빨강 강조 (정렬된 original→corrected 쌍 기반)
function DiffPre({ pairs }) {
  return (
    <div className="aiq-difftext">
      {pairs.map((p, idx) =>
        wordDiff(p.original || '', p.corrected || '')
          .filter(x => x.t !== 'ins')
          .map((x, j) => x.t === 'del'
            ? <del key={`${idx}-${j}`}>{x.v}</del>
            : <span key={`${idx}-${j}`}>{x.v}</span>),
      )}
    </div>
  )
}
// 교정 후 — 추가/교정된 단어를 초록 강조
function DiffPost({ pairs }) {
  return (
    <div className="aiq-difftext">
      {pairs.map((p, idx) =>
        wordDiff(p.original || '', p.corrected || '')
          .filter(x => x.t !== 'del')
          .map((x, j) => x.t === 'ins'
            ? <ins key={`${idx}-${j}`}>{x.v}</ins>
            : <span key={`${idx}-${j}`}>{x.v}</span>),
      )}
    </div>
  )
}

// 교정 후(a) vs 정답지(b) 통합 diff — del=교정후 오류(정답에 없음, 빨강), ins=정답 누락(교정후가 빠뜨림, 초록)
function DiffUnified({ a, b }) {
  const parts = wordDiff(a || '', b || '')
  return (
    <div className="aiq-difftext">
      {parts.map((p, i) =>
        p.t === 'same' ? <span key={i}>{p.v}</span>
          : p.t === 'del' ? <del key={i}>{p.v}</del>
            : <ins key={i}>{p.v}</ins>)}
    </div>
  )
}
// 교정 후(a) vs 정답지(b) 일치 통계
function matchStats(a, b) {
  const parts = wordDiff(a || '', b || '')
  let same = 0, del = 0, ins = 0
  for (const p of parts) {
    if (!p.v.trim().length) continue
    if (p.t === 'same') same++
    else if (p.t === 'del') del++
    else ins++
  }
  const answerWords = same + ins
  const pct = answerWords ? Math.round((same / answerWords) * 100) : (del ? 0 : 100)
  return { same, del, ins, answerWords, pct }
}

// 통계 — 일/주/월 버킷 항목별 평균(차트 + 표). 동적 카테고리 키 대응.
const GRANS = [{ key: 'day', label: '일별' }, { key: 'week', label: '주간' }, { key: 'month', label: '월별' }]
function StatsView() {
  const [granularity, setGranularity] = useState('day')
  const [range, setRange] = useState(() => defaultRange('day'))
  const [channelId, setChannelId] = useState('')
  const [channels, setChannels] = useState([])
  const [data, setData] = useState({ buckets: [], category_keys: [] })
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetchChannels(1, 100).then(d => setChannels(d.channels || [])).catch(() => {})
  }, [])

  // granularity 변경 시 기본 범위 재설정
  const changeGran = (g) => { setGranularity(g); setRange(defaultRange(g)) }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchAiEvalStats({ granularity, from: range.from, to: range.to, channelId: channelId || undefined })
      .then(d => { if (!cancelled) setData(d || { buckets: [], category_keys: [] }) })
      .catch(() => { if (!cancelled) setData({ buckets: [], category_keys: [] }) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [granularity, range.from, range.to, channelId])

  const keys = data.category_keys || []
  const labelOf = (k) => SVC_LABEL[k] || (k === 'stt' ? 'STT 평가' : k)
  const chartData = (data.buckets || []).map(b => {
    const row = { bucket: b.bucket }
    for (const k of keys) row[k] = b.categories?.[k]?.avg ?? null
    return row
  })

  return (
    <div className="aiq-stats">
      <div className="aiq-stats-bar">
        <div className="aiq-gran-tabs">
          {GRANS.map(g => (
            <button key={g.key} className={`aiq-gran-tab${granularity === g.key ? ' active' : ''}`} onClick={() => changeGran(g.key)}>{g.label}</button>
          ))}
        </div>
        <input type="date" value={range.from} onChange={e => setRange(r => ({ ...r, from: e.target.value }))} />
        <span>~</span>
        <input type="date" value={range.to} onChange={e => setRange(r => ({ ...r, to: e.target.value }))} />
        <select value={channelId} onChange={e => setChannelId(e.target.value)}>
          <option value="">전체 채널</option>
          {channels.map(c => <option key={c.id} value={c.id}>{c.name || c.code}</option>)}
        </select>
      </div>

      {loading ? <div className="aiq-empty">불러오는 중…</div>
        : !chartData.length ? <div className="aiq-empty">해당 기간에 평가 데이터가 없습니다.</div>
          : (
            <>
              <div className="aiq-chart">
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                    <XAxis dataKey="bucket" fontSize={11} />
                    <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} fontSize={11} />
                    <Tooltip />
                    <Legend />
                    {keys.map((k, i) => (
                      <Line key={k} type="monotone" dataKey={k} name={labelOf(k)} stroke={LINE_COLORS[i % LINE_COLORS.length]} strokeWidth={2} connectNulls dot={{ r: 2 }} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="aiq-table-scroll">
                <table className="aiq-table">
                  <thead>
                    <tr>
                      <th>기간</th>
                      {keys.map(k => <th key={k} className="aiq-cat-col">{labelOf(k)}</th>)}
                      <th className="aiq-cat-col">세션수</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.buckets.map(b => (
                      <tr key={b.bucket}>
                        <td>{b.bucket}</td>
                        {keys.map(k => {
                          const c = b.categories?.[k]
                          return <td key={k} className="aiq-cat-col">{c ? `${c.avg.toFixed(1)} (${c.n})` : '-'}</td>
                        })}
                        <td className="aiq-cat-col">{b.session_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
    </div>
  )
}

export default function AiQualityEvalPage() {
  const [tab, setTab] = useState('history') // 'history' | 'stats'
  const [sessions, setSessions] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const pageSize = 20
  const [loading, setLoading] = useState(false)

  const [detail, setDetail] = useState(null) // { session }
  const [detailLoading, setDetailLoading] = useState(false)
  const [sessionTitle, setSessionTitle] = useState('')
  const [categoryScores, setCategoryScores] = useState({}) // { key: {score, note} }
  const [savingEval, setSavingEval] = useState(false)
  const [transcript, setTranscript] = useState({ stt: '', corrected: '', corrections: [] })
  const [answerKey, setAnswerKey] = useState('')      // 관리자 입력 정답지
  const [savingAnswer, setSavingAnswer] = useState(false)

  // 통합 아이템 목록 (STT+LLM) — 서버 페이지네이션 + 필터
  const [records, setRecords] = useState([])
  const [recTotal, setRecTotal] = useState(0)
  const [recPage, setRecPage] = useState(1)
  const [allTags, setAllTags] = useState([])
  const [kindFilter, setKindFilter] = useState('')
  const [serviceFilter, setServiceFilter] = useState('')
  const [tagFilter, setTagFilter] = useState('')
  const [matchFilter, setMatchFilter] = useState('') // '' | 'true' | 'false' | 'na'
  const [q, setQ] = useState('')
  const [qDebounced, setQDebounced] = useState('')

  const loadSessions = useCallback(async (p = 1) => {
    setLoading(true)
    try {
      const data = await fetchAiEvalSessions(p, pageSize)
      setSessions(data.sessions || [])
      setTotal(data.total || 0)
      setPage(p)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadSessions(1) }, [loadSessions])

  // 검색어 debounce — 변경 시 1페이지로.
  useEffect(() => {
    const t = setTimeout(() => { setQDebounced(q); setRecPage(1) }, 350)
    return () => clearTimeout(t)
  }, [q])

  // 상세의 레코드 로드 (필터/페이지 변화에 반응)
  useEffect(() => {
    if (!detail) return
    let cancelled = false
    setDetailLoading(true)
    fetchAiEvalSession(detail.session.id, {
      kind: kindFilter || undefined,
      service: serviceFilter || undefined,
      tag: tagFilter || undefined,
      q: qDebounced || undefined,
      match: matchFilter || undefined,
      page: recPage,
      pageSize: REC_PAGE_SIZE,
    })
      .then(data => {
        if (cancelled) return
        setRecords(data.records || [])
        setRecTotal(data.total || 0)
        if (Array.isArray(data.all_tags)) setAllTags(data.all_tags)
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setDetailLoading(false) })
    return () => { cancelled = true }
  }, [detail, kindFilter, serviceFilter, tagFilter, matchFilter, qDebounced, recPage])

  const handleStop = useCallback(async (e, id) => {
    e.stopPropagation()
    if (!window.confirm('이 평가 세션을 종료할까요?')) return
    try { await stopAiEvalSession(id); await loadSessions(page) }
    catch (err) { alert('종료 실패: ' + (err?.message || err)) }
  }, [loadSessions, page])

  const handleDelete = useCallback(async (e, id) => {
    e.stopPropagation()
    if (!window.confirm('이 평가 세션과 기록을 모두 삭제할까요? (되돌릴 수 없음)')) return
    try { await deleteAiEvalSession(id); await loadSessions(page) }
    catch (err) { alert('삭제 실패: ' + (err?.message || err)) }
  }, [loadSessions, page])

  // 목록 행으로 상세 진입 (세션 메타는 목록 응답에서 가져옴 → 레코드는 effect 가 로드)
  const openSession = useCallback((row) => {
    setDetail({ session: row })
    setSessionTitle(row.title || '')
    setCategoryScores(row.category_scores || {})
    setKindFilter(''); setServiceFilter(''); setTagFilter(''); setMatchFilter(''); setQ(''); setQDebounced(''); setRecPage(1)
    setRecords([]); setRecTotal(0); setAllTags([])
    setTranscript({ stt: '', corrected: '', corrections: [] })
    setAnswerKey('')
    fetchAiEvalTranscript(row.id).then(tr => {
      setTranscript(tr || { stt: '', corrected: '', corrections: [] })
      setAnswerKey(tr?.answer_key || '')
    }).catch(() => {})
  }, [])

  const setCatField = (key, field, value) => {
    setCategoryScores(prev => ({
      ...prev,
      [key]: { score: prev[key]?.score ?? null, note: prev[key]?.note ?? '', [field]: value },
    }))
  }

  const saveEval = useCallback(async () => {
    if (!detail) return
    setSavingEval(true)
    try {
      // 빈 항목 제외하고 전송
      const payload = {}
      for (const c of CATEGORIES) {
        const v = categoryScores[c.key]
        if (v && (v.score != null || (v.note && v.note.trim()))) {
          payload[c.key] = { score: v.score ?? null, note: v.note ?? '' }
        }
      }
      await updateAiEvalSession(detail.session.id, { title: sessionTitle, category_scores: payload })
      alert('평가 저장됨')
    } catch (e) {
      alert('저장 실패: ' + (e?.message || e))
    } finally {
      setSavingEval(false)
    }
  }, [detail, sessionTitle, categoryScores])

  const saveAnswerKey = useCallback(async () => {
    if (!detail) return
    setSavingAnswer(true)
    try {
      await updateAiEvalSession(detail.session.id, { answer_key: answerKey })
      alert('정답지 저장됨')
    } catch (e) {
      alert('저장 실패: ' + (e?.message || e))
    } finally {
      setSavingAnswer(false)
    }
  }, [detail, answerKey])

  const onTagsChange = useCallback(async (recId, tags) => {
    setRecords(prev => prev.map(r => r.id === recId ? { ...r, tags } : r))
    setAllTags(prev => Array.from(new Set([...prev, ...tags])).sort())
    try { await updateAiEvalRecord(recId, { tags }) }
    catch (e) { alert('태그 저장 실패: ' + (e?.message || e)) }
  }, [])

  const onFilter = (setter) => (v) => { setter(v); setRecPage(1) }
  const recTotalPages = Math.max(1, Math.ceil(recTotal / REC_PAGE_SIZE))

  // ── 상세 ──
  if (detail) {
    const s = detail.session
    return (
      <div className="aiq-wrap">
        <div className="aiq-topbar">
          <button className="aiq-btn" onClick={() => setDetail(null)}>← 목록</button>
          <h2>{s.channel_name || s.channel_code} 평가</h2>
          <span className={`aiq-status ${s.status}`}>{s.status === 'recording' ? '기록 중' : '종료'}</span>
          <span className="aiq-muted">{fmtTime(s.started_at)} ~ {s.ended_at ? fmtTime(s.ended_at) : '진행 중'}</span>
        </div>

        {/* 항목별 평가 */}
        <div className="aiq-eval-panel">
          <input className="aiq-title" placeholder="평가 제목" value={sessionTitle} onChange={e => setSessionTitle(e.target.value)} />
          <div className="aiq-eval-grid">
            {CATEGORIES.map(c => {
              const v = categoryScores[c.key] || {}
              return (
                <div key={c.key} className="aiq-eval-item">
                  <span className="aiq-eval-label">{c.label}</span>
                  <select value={v.score ?? ''} onChange={e => setCatField(c.key, 'score', e.target.value === '' ? null : Number(e.target.value))}>
                    <option value="">미평가</option>
                    {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}점</option>)}
                  </select>
                  <input className="aiq-eval-memo" placeholder="메모" value={v.note ?? ''} onChange={e => setCatField(c.key, 'note', e.target.value)} />
                </div>
              )
            })}
          </div>
          <button className="aiq-btn primary" onClick={saveEval} disabled={savingEval}>{savingEval ? '저장중…' : '평가 저장'}</button>
        </div>

        {/* 전체 흐름 개요 */}
        <div className="aiq-transcripts">
          <div className="aiq-transcript">
            <div className="aiq-transcript-label">
              교정 전
              {transcript.corrections?.length > 0 && <span className="aiq-legend del">변경/삭제 강조</span>}
            </div>
            {transcript.corrections?.length > 0
              ? <div className="aiq-diffbox"><DiffPre pairs={transcript.corrections} /></div>
              : <textarea readOnly value={transcript.stt} placeholder="STT(교정 전) 내용이 없습니다." />}
          </div>
          <div className="aiq-transcript">
            <div className="aiq-transcript-label">
              교정 후
              {transcript.corrections?.length > 0 && <span className="aiq-legend ins">교정/추가 강조</span>}
            </div>
            {transcript.corrections?.length > 0
              ? <div className="aiq-diffbox"><DiffPost pairs={transcript.corrections} /></div>
              : <textarea readOnly value={transcript.corrected} placeholder="교정 결과가 없습니다." />}
          </div>
        </div>

        {/* 정답지(관리자 입력) + 교정 후 vs 정답지 비교 */}
        <div className="aiq-answer">
          <div className="aiq-transcript-label">
            정답지 (관리자 입력)
            <button className="aiq-btn primary aiq-answer-save" onClick={saveAnswerKey} disabled={savingAnswer}>
              {savingAnswer ? '저장중…' : '정답지 저장'}
            </button>
          </div>
          <textarea
            className="aiq-answer-input"
            value={answerKey}
            onChange={e => setAnswerKey(e.target.value)}
            placeholder="정답 텍스트(ground truth)를 입력하면 교정 후 결과와 비교합니다."
          />
        </div>

        {answerKey.trim() && transcript.corrected?.trim() && (() => {
          const st = matchStats(transcript.corrected, answerKey)
          return (
            <div className="aiq-answer-diff">
              <div className="aiq-transcript-label">
                교정 후 vs 정답지 차이
                <span className="aiq-legend del">교정후 오류</span>
                <span className="aiq-legend ins">정답 누락</span>
                <span className="aiq-match-pct">정답 일치율 {st.pct}%</span>
                <span className="aiq-muted">일치 {st.same} · 오류 {st.del} · 누락 {st.ins} (정답 {st.answerWords}단어)</span>
              </div>
              <div className="aiq-diffbox"><DiffUnified a={transcript.corrected} b={answerKey} /></div>
            </div>
          )
        })()}

        {/* 검색/필터 */}
        <h3 className="aiq-section-title">항목 상세</h3>
        <div className="aiq-filters">
          <input type="text" placeholder="내용 검색…" value={q} onChange={e => setQ(e.target.value)} />
          <select value={kindFilter} onChange={e => onFilter(setKindFilter)(e.target.value)}>
            <option value="">전체 종류</option>
            <option value="stt">STT</option>
            <option value="llm">LLM</option>
          </select>
          <select value={serviceFilter} onChange={e => onFilter(setServiceFilter)(e.target.value)}>
            <option value="">전체 서비스</option>
            {CATEGORIES.filter(c => c.key !== 'stt').map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
          <select value={tagFilter} onChange={e => onFilter(setTagFilter)(e.target.value)}>
            <option value="">전체 태그</option>
            {allTags.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={matchFilter} onChange={e => onFilter(setMatchFilter)(e.target.value)}>
            <option value="">판단 전체</option>
            <option value="true">판단 TRUE</option>
            <option value="false">판단 FALSE</option>
            <option value="na">판단 N/A</option>
          </select>
          <span className="aiq-muted">총 {recTotal}건</span>
        </div>

        {detailLoading ? <div className="aiq-empty">불러오는 중…</div>
          : records.length === 0 ? <div className="aiq-empty">표시할 항목이 없습니다.</div>
            : <div className="aiq-list">
                {records.map(r => <RecordCard key={r.id} rec={r} suggestions={allTags} onTagsChange={onTagsChange} />)}
              </div>}

        {recTotal > REC_PAGE_SIZE && (
          <div className="aiq-pager">
            <button className="aiq-btn" disabled={recPage <= 1} onClick={() => setRecPage(p => p - 1)}>이전</button>
            <span>{recPage} / {recTotalPages}</span>
            <button className="aiq-btn" disabled={recPage >= recTotalPages} onClick={() => setRecPage(p => p + 1)}>다음</button>
          </div>
        )}
      </div>
    )
  }

  // ── 목록 ──
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="aiq-wrap wide">
      <div className="aiq-topbar">
        <h2>AI 품질 평가</h2>
        <div className="aiq-tabs">
          <button className={`aiq-tab-btn${tab === 'history' ? ' active' : ''}`} onClick={() => setTab('history')}>평가 내역</button>
          <button className={`aiq-tab-btn${tab === 'stats' ? ' active' : ''}`} onClick={() => setTab('stats')}>통계</button>
        </div>
        {tab === 'history' && <button className="aiq-btn" onClick={() => loadSessions(page)}>새로고침</button>}
      </div>

      {tab === 'stats' ? <StatsView /> : (
        <>
      {loading ? <div className="aiq-empty">불러오는 중…</div>
        : sessions.length === 0 ? <div className="aiq-empty">평가 세션이 없습니다. [모니터링] 화면에서 [평가 시작]을 누르세요.</div>
          : (
            <div className="aiq-table-scroll">
            <table className="aiq-table">
              <thead>
                <tr>
                  <th>채널</th><th className="aiq-title-col">제목</th><th>상태</th><th>시작</th><th>종료</th><th>건수</th>
                  {CATEGORIES.map(c => <th key={c.key} className="aiq-cat-col">{c.label}</th>)}
                  <th>평균</th><th></th>
                </tr>
              </thead>
              <tbody>
                {sessions.map(s => {
                  const a = avgScore(s.category_scores)
                  return (
                    <tr key={s.id} onClick={() => openSession(s)} className="aiq-row-click">
                      <td>{s.channel_name || s.channel_code}</td>
                      <td className="aiq-title-col" title={s.title || ''}>{s.title || <span className="aiq-muted">(제목 없음)</span>}</td>
                      <td><span className={`aiq-status ${s.status}`}>{s.status === 'recording' ? '기록 중' : '종료'}</span></td>
                      <td>{fmtTime(s.started_at)}</td>
                      <td>{s.ended_at ? fmtTime(s.ended_at) : '-'}</td>
                      <td>{s.record_count}</td>
                      {CATEGORIES.map(c => {
                        const cs = s.category_scores?.[c.key]
                        const sc = cs?.score
                        return (
                          <td key={c.key} className="aiq-cat-col" title={cs?.note || ''}>
                            {sc != null ? `${sc}점` : '-'}
                          </td>
                        )
                      })}
                      <td className="aiq-cat-col">{a ? a.avg.toFixed(1) : '-'}</td>
                      <td>
                        <div className="aiq-row-actions">
                          {s.status === 'recording' && (
                            <button className="aiq-btn aiq-stop" onClick={(e) => handleStop(e, s.id)}>종료</button>
                          )}
                          <button className="aiq-btn aiq-del" onClick={(e) => handleDelete(e, s.id)}>삭제</button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          )}
      <div className="aiq-pager">
        <button className="aiq-btn" disabled={page <= 1} onClick={() => loadSessions(page - 1)}>이전</button>
        <span>{page} / {totalPages}</span>
        <button className="aiq-btn" disabled={page >= totalPages} onClick={() => loadSessions(page + 1)}>다음</button>
      </div>
        </>
      )}
    </div>
  )
}
