import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { useAgentMonitorSocket } from '../../hooks/useAgentMonitorSocket'
import {
  fetchActivePromptSet,
  updatePrompt,
  fetchPromptRevisions,
  notifySettingsChange,
  toggleCaptureAgentCategoryDetection,
  toggleCaptureAgentSubtitleDetection,
  toggleCaptureAgentCorrection,
} from '../../services/adminApi'
import { useAuth } from '../../contexts/AuthContext'
import './styles.css'

// 카드 service → windows-agent PromptStore key 매핑.
// CorrectionCompactCard 는 service 값을 안 갖지만 prompt key 는 subtitle_corrector.
const SERVICE_TO_PROMPT_KEY = {
  category: 'content_classifier',
  subtitle: 'subtitle_status_analyzer',
  caption_broadcast: 'caption_broadcast_monitor',
  breaking_news: 'breaking_news_monitor',
  correction: 'subtitle_corrector',
}

// WaitingRoomPage 채널 상세 하단에 인라인 embed 되는 에이전트 모니터링 패널.
// 과거 별도 페이지(AgentMonitorPage) 의 본문에서 WebRTC 영상 cell 만 제거한 형태 —
// 영상은 WaitingRoomPage 가 이미 자체 비디오 플레이어로 보여주므로 중복 WS 회피.
// LLM Monitor 토글과 자막미송출 fault pill 도 상단 액션 바로 빠져나가 패널은 그 외 요소만.
//
// props:
//   httpBase   서버 프록시 HTTP 베이스 (예: .../api/agent-proxy/remote/CODE/main).
//              /api/config 등 에이전트 REST 호출에 사용.
//   wsUrl      서버 프록시 WS URL (예: wss://.../api/agent-proxy/ws/CODE/main).
//   accessCode 채널 access_code.
//   sourceVariant 'main' | 'backup' — 호출자가 토글 (toolbar 표시 용).

function fmtTime(us) {
  if (!us) return ''
  const d = new Date(us / 1000)
  return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function fmtDuration(ms) {
  if (!ms || ms < 0) return '0s'
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return `${m}m ${s % 60}s`
}

export default function AgentMonitorPanel({
  httpBase, wsUrl, accessCode, sourceVariant, channelId,
  // 상위 (WaitingRoomPage 의 useCaptureAgent WS) 에서 직접 주입하는 토글 상태 override.
  // undefined 면 내부 useAgentMonitorSocket 상태 사용 (fallback). 두 source 의 race 없이 단일화.
  emergencyBroadcastOverride,
  captionBroadcastOverride,
  breakingNewsOverride,
}) {
  const { user: authUser } = useAuth()
  const [leftTab, setLeftTab] = useState('events')   // events | sentences | realtime | corrections | faults
  const [rightTab, setRightTab] = useState('preview') // preview | history | imageProc
  // 판별 히스토리/이미지 처리 row 클릭 시 상세 modal 에 보여줄 항목
  const [detailItem, setDetailItem] = useState(null)
  // 프롬프트 편집 모달이 열려있는 PromptStore key (null → 닫힘)
  const [promptModalKey, setPromptModalKey] = useState(null)
  // 현재 채널에 적용 중인 prompt set 요약 (헤더 표시용).
  // mount 시 + 편집 모달 닫힐 때마다 재조회 — 사용자가 모달 안에서 [모든 채널에 변경 알림]
  // 흐름으로 prompt 가 바뀌었을 가능성을 잡기 위함.
  const [activeSetSummary, setActiveSetSummary] = useState(null)
  const refreshActiveSet = useCallback(() => {
    if (!channelId) return
    fetchActivePromptSet(channelId)
      .then((res) => {
        setActiveSetSummary({
          set_name: res?.set?.name || null,
          is_default_set: !!res?.set?.is_default,
          schedule_name: res?.active_schedule?.program_name || null,
          members_present: res?.members_by_role ? Object.keys(res.members_by_role).length : 0,
          breaking_news_present: !!res?.breaking_news_default,
        })
      })
      .catch(() => setActiveSetSummary(null))
  }, [channelId])
  useEffect(() => { refreshActiveSet() }, [refreshActiveSet])
  // ESC 로 modal 닫기 (상세 modal · 프롬프트 modal 공통)
  useEffect(() => {
    if (!detailItem && !promptModalKey) return undefined
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (detailItem) setDetailItem(null)
      else if (promptModalKey) setPromptModalKey(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [detailItem, promptModalKey])

  const {
    sttEvents,
    sttChunks,
    sttPartial,
    sttFinals,
    corrections,
    faultEvents,
    subtitlePreviewText,
    subtitlePreviewCount,
    llmResults,
    latestCategoryResult,
    latestSubtitleResult,
    latestCaptionBroadcastResult,
    latestBreakingNewsResult,
    latestCorrection,
    categoryConsensus,
    subtitleConsensus,
    captionBroadcastConsensus,
    breakingNewsConsensus,
    breakingNewsEnabled: socketBreakingNewsEnabled,
    captionBroadcastEnabled: socketCaptionBroadcastEnabled,
    emergencyBroadcastEnabled: socketEmergencyBroadcastEnabled,
    categoryDetectionEnabled,
    setCategoryDetectionEnabled,
    subtitleDetectionEnabled,
    setSubtitleDetectionEnabled,
    correctionEnabled,
    setCorrectionEnabled,
  } = useAgentMonitorSocket({ httpBase, wsUrl, accessCode })

  // 파이프라인 단계별 토글 호출 — 낙관적 갱신 후 agent 의 llm_monitor_state WS 가 확정.
  // 실패 시 직전 값으로 롤백. 진행 중인 단계는 toggling state 로 버튼 비활성화.
  const [togglingStage, setTogglingStage] = useState(null)
  const makeStageToggle = useCallback((stageKey, apiFn, setLocal) => async (next) => {
    if (!httpBase || togglingStage === stageKey) return
    setTogglingStage(stageKey)
    setLocal(next) // optimistic
    try {
      await apiFn(httpBase, accessCode, next)
    } catch (err) {
      setLocal(!next) // rollback
      console.error(`[AgentMonitor] ${stageKey} 토글 실패:`, err)
    } finally {
      setTogglingStage(null)
    }
  }, [httpBase, accessCode, togglingStage])

  const toggleCategory = useMemo(
    () => makeStageToggle('category', toggleCaptureAgentCategoryDetection, setCategoryDetectionEnabled),
    [makeStageToggle, setCategoryDetectionEnabled])
  const toggleSubtitle = useMemo(
    () => makeStageToggle('subtitle', toggleCaptureAgentSubtitleDetection, setSubtitleDetectionEnabled),
    [makeStageToggle, setSubtitleDetectionEnabled])
  const toggleCorrection = useMemo(
    () => makeStageToggle('correction', toggleCaptureAgentCorrection, setCorrectionEnabled),
    [makeStageToggle, setCorrectionEnabled])

  // override prop 가 명시적으로 들어오면 그 값을 사용 (상위 useCaptureAgent WS 가 source),
  // 아니면 useAgentMonitorSocket 내부 state 로 fallback. 두 WS source 의 일관성 보장.
  const emergencyBroadcastEnabled = (emergencyBroadcastOverride !== undefined)
    ? emergencyBroadcastOverride : socketEmergencyBroadcastEnabled
  const captionBroadcastEnabled = (captionBroadcastOverride !== undefined)
    ? captionBroadcastOverride : socketCaptionBroadcastEnabled
  const breakingNewsEnabled = (breakingNewsOverride !== undefined)
    ? breakingNewsOverride : socketBreakingNewsEnabled

  // 카테고리 / 자막필요 카드 dim 판단 — 두 게이트가 모두 OFF 일 때만 dim.
  // 한쪽이라도 ON 이면 두 서비스가 실제 호출되므로 dim 안 함.
  const upstreamCardsDimmed = emergencyBroadcastEnabled === false && captionBroadcastEnabled === false

  const imageProcList = useMemo(() => llmResults.slice(0, 100), [llmResults])

  if (!httpBase || !wsUrl) {
    return (
      <div className="amp-inline-empty">
        에이전트 주소가 비어 있어 모니터링을 시작할 수 없습니다 (signaling_http_url / signaling_ws_url 필요).
      </div>
    )
  }

  const variantLabel = sourceVariant === 'backup' ? '백업' : '메인'

  return (
    <section className="amp-inline-root">
      <header className="amp-inline-header">
        <h3 className="amp-inline-title">에이전트 모니터링 <span className="amp-inline-variant">{variantLabel}</span></h3>
        {/* 적용 중인 prompt set / schedule — windows-agent 가 실제 fetch 해서 쓰는 것과 동일.
            스타일은 헤더의 variant / status 와 같은 inline 텍스트 톤 (별도 박스 없음). */}
        {activeSetSummary && (
          <span className="amp-prompt-set-info" title="이 채널에서 현재 LLM 호출에 적용 중인 prompt set">
            <span className="amp-prompt-set-label">적용 셋:</span>
            <span className={`amp-prompt-set-name${activeSetSummary.is_default_set ? ' is-default' : ''}`}>
              {activeSetSummary.set_name
                ? `${activeSetSummary.set_name}${activeSetSummary.is_default_set ? ' (기본)' : ''}`
                : '기본'}
            </span>
            {activeSetSummary.schedule_name && (
              <>
                <span className="amp-prompt-set-sep">·</span>
                <span className="amp-prompt-set-label">편성:</span>
                <span className="amp-prompt-set-schedule">{activeSetSummary.schedule_name}</span>
              </>
            )}
          </span>
        )}
      </header>

      {/* 본문: 좌측 LLM 컴팩트 카드 수직 stack + 우측 탭 영역 (이벤트 / Preview 등) */}
      <div className="amp-inline-main">
        <div className="amp-inline-llm-col">
          <LlmCompactCard title="카테고리 판별" result={latestCategoryResult} consensus={categoryConsensus}
            promptKey={SERVICE_TO_PROMPT_KEY.category} onOpenPrompt={setPromptModalKey}
            disabled={categoryDetectionEnabled === false || upstreamCardsDimmed} disabledLabel="OFF"
            stageEnabled={categoryDetectionEnabled} onToggleStage={toggleCategory}
            stageBusy={togglingStage === 'category'} />
          <LlmCompactCard title="자막필요 판별" result={latestSubtitleResult} consensus={subtitleConsensus}
            promptKey={SERVICE_TO_PROMPT_KEY.subtitle} onOpenPrompt={setPromptModalKey}
            disabled={subtitleDetectionEnabled === false || upstreamCardsDimmed} disabledLabel="OFF"
            stageEnabled={subtitleDetectionEnabled} onToggleStage={toggleSubtitle}
            stageBusy={togglingStage === 'subtitle'} />
          <CorrectionCompactCard title="자막 교정" result={latestCorrection}
            promptKey={SERVICE_TO_PROMPT_KEY.correction} onOpenPrompt={setPromptModalKey}
            disabled={correctionEnabled === false || emergencyBroadcastEnabled === false} disabledLabel="OFF"
            stageEnabled={correctionEnabled} onToggleStage={toggleCorrection}
            stageBusy={togglingStage === 'correction'} />
          <LlmCompactCard title="폐쇄자막 송출 모니터링" result={latestCaptionBroadcastResult} consensus={captionBroadcastConsensus}
            promptKey={SERVICE_TO_PROMPT_KEY.caption_broadcast} onOpenPrompt={setPromptModalKey}
            disabled={captionBroadcastEnabled === false} disabledLabel="OFF" />
          <LlmCompactCard title="긴급 속보/특보 모니터링" result={latestBreakingNewsResult} consensus={breakingNewsConsensus}
            promptKey={SERVICE_TO_PROMPT_KEY.breaking_news} onOpenPrompt={setPromptModalKey}
            disabled={breakingNewsEnabled === false} disabledLabel="OFF" />
        </div>

        <div className="amp-inline-tabs-row">
          <div className="amp-cell amp-cell-left-bottom">
            <div className="amp-tabs">
              <TabBtn active={leftTab === 'events'} onClick={() => setLeftTab('events')}>이벤트 로그 ({sttEvents.length})</TabBtn>
              <TabBtn active={leftTab === 'sentences'} onClick={() => setLeftTab('sentences')}>문장 목록 ({sttChunks.length})</TabBtn>
              <TabBtn active={leftTab === 'realtime'} onClick={() => setLeftTab('realtime')}>실시간 P/F ({sttFinals.length})</TabBtn>
              <TabBtn active={leftTab === 'corrections'} onClick={() => setLeftTab('corrections')}>교정 목록 ({corrections.length})</TabBtn>
              <TabBtn active={leftTab === 'faults'} onClick={() => setLeftTab('faults')}>장애 이력 ({faultEvents.length})</TabBtn>
            </div>
            <div className="amp-tab-body">
              {leftTab === 'events' && <EventList items={sttEvents} />}
              {leftTab === 'sentences' && <SentenceList items={sttChunks} />}
              {leftTab === 'realtime' && <SttRealtimeView partial={sttPartial} finals={sttFinals} />}
              {leftTab === 'corrections' && <CorrectionList items={corrections} />}
              {leftTab === 'faults' && <FaultList items={faultEvents} />}
            </div>
          </div>

          <div className="amp-cell amp-cell-right-bottom">
            <div className="amp-tabs">
              <TabBtn active={rightTab === 'preview'} onClick={() => setRightTab('preview')}>송출 자막 미리보기 ({subtitlePreviewCount})</TabBtn>
              <TabBtn active={rightTab === 'history'} onClick={() => setRightTab('history')}>판별 히스토리 ({llmResults.length})</TabBtn>
              <TabBtn active={rightTab === 'imageProc'} onClick={() => setRightTab('imageProc')}>이미지 처리</TabBtn>
            </div>
            <div className="amp-tab-body">
              {rightTab === 'preview' && <SubtitlePreviewBox text={subtitlePreviewText} />}
              {rightTab === 'history' && <HistoryList items={llmResults} onItemClick={setDetailItem} />}
              {rightTab === 'imageProc' && <ImageProcList items={imageProcList} onItemClick={setDetailItem} />}
            </div>
          </div>
        </div>
      </div>

      {detailItem && (
        <LlmDetailModal item={detailItem} onClose={() => setDetailItem(null)} />
      )}

      {promptModalKey && (
        <PromptEditorModal
          promptKey={promptModalKey}
          channelId={channelId}
          onClose={() => { setPromptModalKey(null); refreshActiveSet(); }}
        />
      )}
    </section>
  )
}

function TabBtn({ active, onClick, children }) {
  return (
    <button className={`amp-tab-btn${active ? ' active' : ''}`} onClick={onClick}>{children}</button>
  )
}

function LlmCard({ title, result }) {
  if (!result) {
    return (
      <div className="amp-llm-card">
        <div className="amp-llm-title">{title}</div>
        <div className="amp-llm-badge unknown">대기</div>
        <div className="amp-llm-reason">아직 결과 없음</div>
      </div>
    )
  }
  const { isMatch, reason, skipped, skipReason, error, elapsedMs, resolution, resized } = result
  let badge = 'unknown'
  let badgeText = 'N/A'
  if (error) { badge = 'error'; badgeText = '오류' }
  else if (skipped) { badge = 'unknown'; badgeText = 'SKIP' }
  else if (isMatch === true) { badge = 'true'; badgeText = 'TRUE' }
  else if (isMatch === false) { badge = 'false'; badgeText = 'FALSE' }
  return (
    <div className="amp-llm-card">
      <div className="amp-llm-title">{title}</div>
      <div className={`amp-llm-badge ${badge}`}>{badgeText}</div>
      <div className="amp-llm-reason">
        {skipped ? `(스킵: ${skipReason || '카테고리 불일치'})` : (reason || '-')}
      </div>
      <div className="amp-llm-meta">
        {resolution || '?'} → {resized || '?'} · {elapsedMs ?? 0}ms
      </div>
    </div>
  )
}

// 같은 LLM 응답이 windows-agent 의 consensus_n 회 연속 일치할 때 갱신되는 "확정 상태" 아이콘.
// 다운스트림 게이트 (자막 교정 / 송출 / caption_broadcast) 는 이 값으로 동작한다.
//   confirmedState 1=TRUE / 2=FALSE / 4=error / 0=미확정 (아직 N 회 연속 못 채움)
// 한 글자 아이콘만 노출하고, 누적 분수 / 확정 시각 등 상세는 tooltip 으로 제공.
function ConsensusBadge({ consensus }) {
  if (!consensus) {
    return <span className="amp-llm-consensus-badge unknown" title="확정 상태 정보 없음" aria-label="확정 상태 정보 없음">·</span>
  }
  const { confirmedState, confirmedSinceMs, currentStreak, threshold, lastState } = consensus
  if (confirmedState === 0) {
    const hint = lastState === 1 ? 'TRUE 누적'
      : lastState === 2 ? 'FALSE 누적'
      : lastState === 4 ? 'error 누적'
      : ''
    const title = `미확정 (${currentStreak}/${threshold}${hint ? ' · ' + hint : ''})`
    return <span className="amp-llm-consensus-badge unknown" title={title} aria-label={title}>?</span>
  }
  let cls = 'unknown'
  let icon = '·'
  let label = '확정 —'
  if (confirmedState === 1)      { cls = 'true';  icon = '✓'; label = '확정 TRUE' }
  else if (confirmedState === 2) { cls = 'false'; icon = '✗'; label = '확정 FALSE' }
  else if (confirmedState === 4) { cls = 'error'; icon = '!'; label = '확정 오류' }
  const sinceLabel = confirmedSinceMs > 0
    ? new Date(confirmedSinceMs).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : ''
  const title = sinceLabel ? `${label} · 확정 시각 ${sinceLabel}` : label
  return <span className={`amp-llm-consensus-badge ${cls}`} title={title} aria-label={title}>{icon}</span>
}

// 파이프라인 단계 ON/OFF 토글 pill — 카드 헤더에 위치. agent 와 실시간 동기화.
//   enabled: true(ON) | false(OFF) | null(아직 모름 — 비활성)
//   OFF 면 해당 단계 판정을 "항상 통과(true)"로 간주한다는 의미.
function StageToggle({ enabled, onToggle, busy }) {
  const known = enabled === true || enabled === false
  const on = enabled !== false  // null/true → ON 표시
  return (
    <button
      type="button"
      className={`amp-stage-toggle${on ? ' on' : ' off'}`}
      disabled={busy || !known || !onToggle}
      aria-pressed={on}
      onClick={(e) => { e.stopPropagation(); if (onToggle) onToggle(!on) }}
      title={on
        ? '이 단계 ON — 클릭하면 OFF (OFF 시 항상 통과)'
        : '이 단계 OFF (판정 결과를 항상 통과로 간주) — 클릭하면 ON'}
    >{busy ? '…' : (on ? 'ON' : 'OFF')}</button>
  )
}

// 인라인 패널용 컴팩트 카드 — 기본은 1줄 (제목 + 배지), 클릭 시 상세 펼침.
// consensus prop 이 있으면 raw 배지 옆에 "확정 상태" 배지를 추가로 표시.
// stageEnabled/onToggleStage 가 있으면 헤더에 ON/OFF 토글 pill 을 노출.
function LlmCompactCard({ title, result, consensus, promptKey, onOpenPrompt, disabled, disabledLabel,
                         stageEnabled, onToggleStage, stageBusy }) {
  const [open, setOpen] = useState(false)
  let badge = 'unknown'
  let badgeText = '대기'
  if (result) {
    if (result.error) { badge = 'error'; badgeText = '오류' }
    else if (result.skipped) { badge = 'unknown'; badgeText = 'SKIP' }
    else if (result.isMatch === true) { badge = 'true'; badgeText = 'TRUE' }
    else if (result.isMatch === false) { badge = 'false'; badgeText = 'FALSE' }
  }
  return (
    <div className={`amp-llm-compact${open ? ' open' : ''}${disabled ? ' disabled' : ''}`}>
      <div className="amp-llm-compact-head-row">
        <button type="button" className="amp-llm-compact-head" onClick={() => setOpen(v => !v)}>
          <span className="amp-llm-compact-caret">▶</span>
          <span className="amp-llm-compact-title">{title}</span>
          <span className={`amp-llm-badge ${badge}`}>{badgeText}</span>
          <ConsensusBadge consensus={consensus} />
          {disabled && (
            <span className="amp-llm-disabled-label" title="외부 토글로 OFF — 호출 자체가 skip 됨">
              {disabledLabel || 'OFF'}
            </span>
          )}
        </button>
        {onToggleStage && (
          <StageToggle enabled={stageEnabled} onToggle={onToggleStage} busy={stageBusy} />
        )}
        {promptKey && onOpenPrompt && (
          <button
            type="button"
            className="amp-llm-prompt-btn"
            onClick={(e) => { e.stopPropagation(); onOpenPrompt(promptKey) }}
            title="프롬프트 설정"
            aria-label="프롬프트 설정"
          >⚙</button>
        )}
      </div>
      {open && (
        <div className="amp-llm-compact-detail">
          {!result ? (
            <div className="reason">아직 결과 없음</div>
          ) : (
            <>
              <div className="reason">
                {result.skipped
                  ? `(스킵: ${result.skipReason || '카테고리 불일치'})`
                  : (result.reason || '-')}
              </div>
              <div className="meta">
                {result.resolution || '?'} → {result.resized || '?'} · {result.elapsedMs ?? 0}ms
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

// 자막 교정 컴팩트 카드 — stt_correction_result 의 최신 결과 표시.
//   결과 없음 → '대기'
//   error    → '오류'
//   교정 발생 (corrected !== original) → '교정'
//   변경 없음 → '무변경'
function CorrectionCompactCard({ title, result, promptKey, onOpenPrompt, disabled, disabledLabel,
                               stageEnabled, onToggleStage, stageBusy }) {
  const [open, setOpen] = useState(false)
  let badge = 'unknown'
  let badgeText = '대기'
  if (result) {
    if (result.error) { badge = 'error'; badgeText = '오류' }
    else if (result.corrected && result.corrected !== result.original) {
      badge = 'true'; badgeText = '교정'
    } else {
      badge = 'false'; badgeText = '무변경'
    }
  }
  return (
    <div className={`amp-llm-compact${open ? ' open' : ''}${disabled ? ' disabled' : ''}`}>
      <div className="amp-llm-compact-head-row">
        <button type="button" className="amp-llm-compact-head" onClick={() => setOpen(v => !v)}>
          <span className="amp-llm-compact-caret">▶</span>
          <span className="amp-llm-compact-title">{title}</span>
          <span className={`amp-llm-badge ${badge}`}>{badgeText}</span>
          {disabled && (
            <span className="amp-llm-disabled-label" title="외부 토글로 OFF — 호출 자체가 skip 됨">
              {disabledLabel || 'OFF'}
            </span>
          )}
        </button>
        {onToggleStage && (
          <StageToggle enabled={stageEnabled} onToggle={onToggleStage} busy={stageBusy} />
        )}
        {promptKey && onOpenPrompt && (
          <button
            type="button"
            className="amp-llm-prompt-btn"
            onClick={(e) => { e.stopPropagation(); onOpenPrompt(promptKey) }}
            title="프롬프트 설정"
            aria-label="프롬프트 설정"
          >⚙</button>
        )}
      </div>
      {open && (
        <div className="amp-llm-compact-detail">
          {!result ? (
            <div className="reason">아직 결과 없음</div>
          ) : result.error ? (
            <>
              <div className="reason">오류: {result.reason || '-'}</div>
              <div className="meta">{result.elapsedMs ?? 0}ms</div>
            </>
          ) : (
            <>
              <div className="reason">
                <div>원문: {result.original || '-'}</div>
                <div>→ {result.corrected || '(변경 없음)'}</div>
                {result.reason && <div className="amp-correction-reason">{result.reason}</div>}
              </div>
              <div className="meta">{result.elapsedMs ?? 0}ms</div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function EventList({ items }) {
  if (!items.length) return <div className="amp-list-empty">이벤트 없음</div>
  return (
    <ul className="amp-list">
      {items.map((it, i) => (
        <li key={`${it.ts}-${i}`} className={`amp-event amp-event-${it.kind.toLowerCase()}`}>
          <span className="amp-event-time">{fmtTime(it.ts)}</span>
          <span className={`amp-event-kind kind-${it.kind.toLowerCase()}`}>{it.kind}</span>
          <span className="amp-event-meta">{it.meta}</span>
          <span className="amp-event-text">{it.text}</span>
        </li>
      ))}
    </ul>
  )
}

function SentenceList({ items }) {
  if (!items.length) return <div className="amp-list-empty">문장 없음</div>
  return (
    <ul className="amp-list">
      {items.map((it, i) => (
        <li key={`${it.gradUs}-${i}`} className="amp-sentence">
          <span className="amp-sentence-time">{fmtTime(it.gradUs)}</span>
          {it.speakerLabel && <span className="amp-sentence-speaker">{it.speakerLabel}</span>}
          <span className="amp-sentence-delta">+{it.deltaMs}ms</span>
          <span className="amp-sentence-text">{it.text}</span>
        </li>
      ))}
    </ul>
  )
}

// STT 엔진 원본 partial/final 실시간 표시.
// 상단: 현재 인식 중(partial) — 확정 전까지 계속 갱신. 하단: 확정(final) 목록(최신 위).
function SttRealtimeView({ partial, finals }) {
  const partialLabel = partial && partial.speaker >= 0 ? `화자${partial.speaker + 1} ` : ''
  return (
    <div className="amp-rt">
      <div className="amp-rt-partial" title="인식 중(partial) — 확정 전까지 계속 갱신됩니다">
        {partial && partial.text
          ? <span className="amp-rt-partial-text">{partialLabel}{partial.text}</span>
          : <span className="amp-rt-empty">… (인식 대기)</span>}
      </div>
      {!finals.length ? (
        <div className="amp-list-empty">확정 결과 없음</div>
      ) : (
        <ul className="amp-list amp-rt-finals">
          {finals.map((it, i) => (
            <li key={`${it.ts}-${i}`} className="amp-sentence">
              <span className="amp-sentence-time">{fmtTime(it.ts)}</span>
              {it.speaker >= 0 && <span className="amp-sentence-speaker">화자{it.speaker + 1}</span>}
              <span className="amp-sentence-text">{it.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function CorrectionList({ items }) {
  if (!items.length) return <div className="amp-list-empty">교정 결과 없음</div>
  return (
    <ul className="amp-list">
      {items.map((it, i) => (
        <li key={`${it.ts}-${i}`} className={`amp-correction${it.error ? ' has-error' : ''}`}>
          <span className="amp-correction-time">{fmtTime(it.ts)}</span>
          <div className="amp-correction-body">
            <div className="amp-correction-original">원문: {it.original}</div>
            {it.error ? (
              <div className="amp-correction-error">오류: {it.reason}</div>
            ) : (
              <>
                <div className="amp-correction-corrected">→ {it.corrected || '(변경 없음)'}</div>
                {it.reason && <div className="amp-correction-reason">{it.reason}</div>}
              </>
            )}
          </div>
          <span className="amp-correction-elapsed">{it.elapsedMs ?? 0}ms</span>
        </li>
      ))}
    </ul>
  )
}

function FaultList({ items }) {
  if (!items.length) return <div className="amp-list-empty">장애 이력 없음</div>
  return (
    <ul className="amp-list">
      {items.map((it, i) => (
        <li key={`${it.ts}-${i}-${it.active ? 'a' : 'c'}`} className={`amp-fault-row${it.active ? ' active' : ' cleared'}`}>
          <span className="amp-fault-time">{fmtTime((it.ts || 0) * 1000)}</span>
          <span className={`amp-fault-status amp-level-${it.level}`}>{it.active ? '발생' : '해제'}</span>
          <span className="amp-fault-name">{it.name || it.fault}</span>
          <span className="amp-fault-duration">{fmtDuration(it.durationMs)}</span>
          <span className="amp-fault-msg">{it.message}</span>
        </li>
      ))}
    </ul>
  )
}

function SubtitlePreviewBox({ text }) {
  const ref = useRef(null)
  useEffect(() => {
    const el = ref.current
    if (el) el.scrollTop = el.scrollHeight
  }, [text])
  return (
    <textarea
      ref={ref}
      className="amp-preview-textarea"
      readOnly
      value={text}
      placeholder="자막 송출 대기 중..."
    />
  )
}

function HistoryList({ items, onItemClick }) {
  if (!items.length) return <div className="amp-list-empty">판별 결과 없음</div>
  return (
    <ul className="amp-list">
      {items.map((it, i) => {
        const cls = it.error ? 'error' : it.skipped ? 'skip' : (it.isMatch === true ? 'true' : it.isMatch === false ? 'false' : 'unknown')
        const text = it.skipped ? `SKIP — ${it.skipReason || '카테고리 불일치'}`
          : it.error ? `오류 — ${it.reason}`
          : `${it.isMatch === true ? 'TRUE' : it.isMatch === false ? 'FALSE' : '?'} — ${it.reason || ''}`
        return (
          <li
            key={`${it.ts}-${i}`}
            className={`amp-history-row amp-history-${cls} amp-row-clickable`}
            onClick={() => onItemClick && onItemClick(it)}
            title="클릭 시 상세보기"
          >
            <span className="amp-history-time">{fmtTime(it.ts)}</span>
            <span className={`amp-history-service service-${it.service}`}>{it.service}</span>
            <span className="amp-history-text">{text}</span>
            <span className="amp-history-elapsed">{it.elapsedMs ?? 0}ms</span>
          </li>
        )
      })}
    </ul>
  )
}

function ImageProcList({ items, onItemClick }) {
  if (!items.length) return <div className="amp-list-empty">처리 로그 없음</div>
  return (
    <ul className="amp-list">
      {items.map((it, i) => (
        <li
          key={`${it.ts}-${i}`}
          className="amp-image-row amp-row-clickable"
          onClick={() => onItemClick && onItemClick(it)}
          title="클릭 시 상세보기"
        >
          <span className="amp-image-time">{fmtTime(it.ts)}</span>
          <span className={`amp-image-service service-${it.service}`}>{it.service}</span>
          <span className="amp-image-res">{it.resolution} → {it.resized}</span>
          <span className="amp-image-size">{it.jpegSize ? `${Math.round(it.jpegSize / 1024)}KB` : '-'}</span>
        </li>
      ))}
    </ul>
  )
}

// monitor.html 의 historyDetailModal 패턴을 React 로 이식.
// 이미지(base64 data URL) + service + time + isMatch 배지 + reason + meta (resolution/resized/jpegSize/elapsed).
function LlmDetailModal({ item, onClose }) {
  const serviceLabel = item.service === 'category' ? '카테고리 판별'
    : item.service === 'subtitle' ? '자막필요 판별'
    : item.service === 'caption_broadcast' ? '폐쇄자막 송출 모니터링'
    : item.service === 'breaking_news' ? '긴급 속보/특보 모니터링'
    : (item.service || '-')

  let badge = 'unknown'
  let badgeText = '?'
  let reasonText = item.reason || '(사유 없음)'
  if (item.skipped) {
    badge = 'unknown'
    badgeText = 'SKIPPED'
    reasonText = item.skipReason === 'category_error' ? '(Category 호출 에러로 스킵)'
      : item.skipReason === 'category_mismatch' ? '(카테고리 불일치로 스킵)'
      : item.skipReason === 'subtitle_error' ? '(Subtitle 호출 에러로 스킵)'
      : item.skipReason === 'subtitle_mismatch' ? '(자막필요 판정 false 로 스킵)'
      : item.skipReason === 'stt_stale' ? '(STT 신선도 미달로 스킵)'
      : (item.skipReason ? `(스킵: ${item.skipReason})` : '(스킵)')
  } else if (item.error) {
    badge = 'error'; badgeText = '오류'
  } else if (item.isMatch === true) {
    badge = 'true'; badgeText = 'TRUE'
  } else if (item.isMatch === false) {
    badge = 'false'; badgeText = 'FALSE'
  }

  const jpegKb = item.jpegSize ? `${(item.jpegSize / 1024).toFixed(1)} KB` : '-'
  const elapsedSec = (typeof item.elapsedMs === 'number')
    ? `${(item.elapsedMs / 1000).toFixed(2)} s (${item.elapsedMs}ms)` : '-'

  return (
    <div className="amp-modal-overlay" onClick={onClose}>
      <div className="amp-modal" onClick={(e) => e.stopPropagation()}>
        <header className="amp-modal-header">
          <h3>상세 — {serviceLabel}</h3>
          <button type="button" className="amp-modal-close" onClick={onClose} aria-label="닫기">×</button>
        </header>
        <div className="amp-modal-body">
          <div className="amp-modal-image">
            {item.image ? (
              <img src={item.image} alt="" />
            ) : (
              <div className="amp-modal-image-empty">이미지 없음</div>
            )}
          </div>
          <div className="amp-modal-info">
            <div className="amp-modal-row">
              <span className="k">서비스</span>
              <span className="v">{serviceLabel}</span>
            </div>
            <div className="amp-modal-row">
              <span className="k">시각</span>
              <span className="v">{fmtTime(item.ts)}</span>
            </div>
            <div className="amp-modal-row">
              <span className="k">판정</span>
              <span className={`v amp-llm-badge ${badge}`}>{badgeText}</span>
            </div>
            <div className="amp-modal-row amp-modal-row-block">
              <span className="k">사유</span>
              <span className="v reason">{reasonText}</span>
            </div>
            <div className="amp-modal-row">
              <span className="k">원본 해상도</span>
              <span className="v">{item.resolution || '-'}</span>
            </div>
            <div className="amp-modal-row">
              <span className="k">리사이즈</span>
              <span className="v">{item.resized || '-'}</span>
            </div>
            <div className="amp-modal-row">
              <span className="k">JPEG 크기</span>
              <span className="v">{jpegKb}</span>
            </div>
            <div className="amp-modal-row">
              <span className="k">처리시간</span>
              <span className="v">{elapsedSec}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// 프롬프트 키 → 표시용 라벨 (modal 헤더용). windows-agent PromptStore key 기준.
const PROMPT_KEY_LABELS = {
  content_classifier: '카테고리 판별',
  subtitle_status_analyzer: '자막필요 판별',
  caption_broadcast_monitor: '폐쇄자막 송출 모니터링',
  breaking_news_monitor: '긴급 속보/특보 모니터링',
  subtitle_corrector: '자막 교정',
}

// 프롬프트 편집 + 변경 이력 modal.
// 새 흐름 (server-side):
// - 마운트 시 server `GET /api/admin/prompt-sets/active?channel_id=...` 로 현재 적용 prompt 들을 조회.
//   role = breaking_news_monitor 면 응답의 breaking_news_default 사용 (set 무관). 그 외는 members_by_role[role].
// - 저장: server `PUT /api/admin/prompts/:promptId` (서버가 prompt + revision 저장).
//   저장 직후 `POST /api/admin/prompts/notify-change` 로 모든 채널 agent 에 broadcast.
// - 이력: `GET /api/admin/prompts/:promptId/revisions`.
function PromptEditorModal({ promptKey, channelId, onClose }) {
  const [tab, setTab] = useState('edit')           // 'edit' | 'history'
  const [promptId, setPromptId] = useState(null)
  const [promptName, setPromptName] = useState('')
  const [promptIsDefault, setPromptIsDefault] = useState(false)
  const [system, setSystem] = useState('')
  const [user, setUser] = useState('')
  const [activeSetName, setActiveSetName] = useState('')
  const [activeScheduleName, setActiveScheduleName] = useState('')
  const [label] = useState(PROMPT_KEY_LABELS[promptKey] || promptKey)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [savedAt, setSavedAt] = useState(null)

  // 고급 파라미터 (LLM body merge): 빈 문자열 = override 없음.
  const [paramTemperature, setParamTemperature] = useState('')
  const [paramMaxTokens, setParamMaxTokens] = useState('')
  const [paramTopP, setParamTopP] = useState('')
  const [paramResponseFormat, setParamResponseFormat] = useState('none')
  const [paramJsonSchema, setParamJsonSchema] = useState('')
  const [paramExtra, setParamExtra] = useState('')

  const loadHistory = async (pid) => {
    if (!pid) { setHistory([]); setHistoryLoading(false); return }
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const res = await fetchPromptRevisions(pid)
      setHistory(Array.isArray(res?.revisions) ? res.revisions : [])
    } catch (e) {
      setHistoryError(e?.message || '이력 조회 실패')
    } finally {
      setHistoryLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    if (!channelId) {
      setError('channel_id 가 없습니다')
      setLoading(false)
      return
    }
    fetchActivePromptSet(channelId)
      .then((res) => {
        if (!active) return
        setActiveSetName(res?.set?.name || (res?.set ? '' : '(기본 셋 미지정)'))
        setActiveScheduleName(res?.active_schedule?.program_name || '(active schedule 없음)')
        // role 별 prompt 선택: breaking_news_monitor 는 set 무관 default prompt 사용.
        const target = promptKey === 'breaking_news_monitor'
          ? (res?.breaking_news_default || null)
          : ((res?.members_by_role || {})[promptKey] || null)
        if (!target) {
          setError(promptKey === 'breaking_news_monitor'
            ? '긴급 속보 기본 prompt 가 없습니다. [라이브러리] 탭에서 등록하세요.'
            : `이 role 의 prompt 가 active set 에 없습니다. 라이브러리/셋 설정을 확인하세요.`)
          return
        }
        setPromptId(target.id)
        setPromptName(target.name || '')
        // breaking_news_monitor 는 항상 default prompt 사용 — 서버에서 is_default=true.
        // 다른 role 은 active set 멤버의 is_default 플래그 그대로 반영.
        setPromptIsDefault(!!target.is_default)
        setSystem(target.system_prompt || '')
        setUser(target.user_prompt || '')

        const p = (target.params && typeof target.params === 'object') ? target.params : {}
        setParamTemperature(p.temperature != null ? String(p.temperature) : '')
        setParamMaxTokens(p.max_tokens != null ? String(p.max_tokens) : '')
        setParamTopP(p.top_p != null ? String(p.top_p) : '')
        if (p.response_format && typeof p.response_format === 'object') {
          if (p.response_format.type === 'json_schema') {
            setParamResponseFormat('json_schema')
            setParamJsonSchema(JSON.stringify(p.response_format.json_schema ?? {}, null, 2))
          } else if (p.response_format.type === 'json_object') {
            setParamResponseFormat('json_object')
            setParamJsonSchema('')
          } else {
            setParamResponseFormat('none')
            setParamJsonSchema('')
          }
        } else {
          setParamResponseFormat('none')
          setParamJsonSchema('')
        }
        const { temperature, max_tokens, top_p, response_format, ...rest } = p
        setParamExtra(Object.keys(rest).length > 0 ? JSON.stringify(rest, null, 2) : '')

        // 이력 로드 — promptId 가 정해진 다음.
        loadHistory(target.id)
      })
      .catch(e => { if (active) setError(e?.message || 'active prompt 조회 실패') })
      .finally(() => { if (active) setLoading(false) })

    return () => { active = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptKey, channelId])

  // 고급 파라미터 폼 값들을 params 객체로 직렬화. 빈 값은 키 자체를 빼서
  // windows-agent 가 "override 없음" 으로 인식하게 함.
  const buildParams = () => {
    const params = {}
    if (paramTemperature !== '') {
      const v = Number(paramTemperature)
      if (Number.isNaN(v) || v < 0 || v > 2) throw new Error('temperature 는 0 ~ 2')
      params.temperature = v
    }
    if (paramMaxTokens !== '') {
      const v = parseInt(paramMaxTokens, 10)
      if (Number.isNaN(v) || v < 0) throw new Error('max_tokens 는 0 이상의 정수')
      params.max_tokens = v
    }
    if (paramTopP !== '') {
      const v = Number(paramTopP)
      if (Number.isNaN(v) || v < 0 || v > 1) throw new Error('top_p 는 0 ~ 1')
      params.top_p = v
    }
    if (paramResponseFormat === 'json_object') {
      params.response_format = { type: 'json_object' }
    } else if (paramResponseFormat === 'json_schema') {
      let schema
      try {
        schema = JSON.parse(paramJsonSchema || '{}')
      } catch {
        throw new Error('JSON Schema 의 JSON 형식이 올바르지 않습니다')
      }
      params.response_format = { type: 'json_schema', json_schema: schema }
    }
    if (paramExtra.trim()) {
      let obj
      try {
        obj = JSON.parse(paramExtra)
      } catch {
        throw new Error('extra 의 JSON 형식이 올바르지 않습니다')
      }
      if (typeof obj !== 'object' || Array.isArray(obj) || obj === null) {
        throw new Error('extra 는 JSON 객체여야 합니다')
      }
      Object.assign(params, obj)
    }
    return params
  }

  const handleSave = async () => {
    if (!promptId) { setError('수정할 prompt id 가 없습니다'); return }
    setSaving(true)
    setError('')
    let params
    try {
      params = buildParams()
    } catch (e) {
      setError(e.message)
      setSaving(false)
      return
    }
    try {
      await updatePrompt(promptId, {
        system_prompt: system,
        user_prompt: user,
        params,
      })
      setSavedAt(Date.now())
      // 모든 채널 windows-agent 에 즉시 변경 알림 → 1초 이내 반영.
      notifySettingsChange().catch(() => { /* 알림 실패해도 prompt 저장 자체는 성공이므로 무시 */ })
      // 이력 새로고침
      loadHistory(promptId)
    } catch (e) {
      setError(e?.message || '저장 실패')
    } finally {
      setSaving(false)
    }
  }

  // 이력 항목의 system/user/params 값으로 textarea 복원 후 편집 탭으로 전환.
  // server revision 은 전체 스냅샷이므로 모든 필드를 복원.
  const handleRestore = (rev) => {
    if (rev.system_prompt != null) setSystem(rev.system_prompt)
    if (rev.user_prompt != null) setUser(rev.user_prompt)
    const p = (rev.params && typeof rev.params === 'object') ? rev.params : {}
    setParamTemperature(p.temperature != null ? String(p.temperature) : '')
    setParamMaxTokens(p.max_tokens != null ? String(p.max_tokens) : '')
    setParamTopP(p.top_p != null ? String(p.top_p) : '')
    if (p.response_format?.type === 'json_schema') {
      setParamResponseFormat('json_schema')
      setParamJsonSchema(JSON.stringify(p.response_format.json_schema ?? {}, null, 2))
    } else if (p.response_format?.type === 'json_object') {
      setParamResponseFormat('json_object')
      setParamJsonSchema('')
    } else {
      setParamResponseFormat('none')
      setParamJsonSchema('')
    }
    const { temperature, max_tokens, top_p, response_format, ...rest } = p
    setParamExtra(Object.keys(rest).length > 0 ? JSON.stringify(rest, null, 2) : '')
    setTab('edit')
  }

  return (
    <div className="amp-modal-overlay" onClick={onClose}>
      <div className="amp-modal amp-prompt-modal" onClick={(e) => e.stopPropagation()}>
        <header className="amp-modal-header">
          <div>
            <h3>프롬프트 설정 — {label}</h3>
            <div className="amp-prompt-subtitle">
              {promptKey === 'breaking_news_monitor'
                ? '긴급 속보/특보 모니터 — 항상 기본 prompt 사용 (set 무관)'
                : `현재 적용: ${activeSetName || '(없음)'} · 스케줄: ${activeScheduleName}`}
              {promptName ? <span className="amp-prompt-name"> · {promptName}</span> : null}
            </div>
          </div>
          <button type="button" className="amp-modal-close" onClick={onClose} aria-label="닫기">×</button>
        </header>

        <div className="amp-prompt-tabs">
          <button
            type="button"
            className={`amp-prompt-tab-btn${tab === 'edit' ? ' active' : ''}`}
            onClick={() => setTab('edit')}
          >편집</button>
          <button
            type="button"
            className={`amp-prompt-tab-btn${tab === 'history' ? ' active' : ''}`}
            onClick={() => setTab('history')}
          >변경 이력{history.length > 0 ? ` (${history.length})` : ''}</button>
        </div>

        {error && <div className="amp-prompt-error">{error}</div>}

        {tab === 'edit' && !loading && promptIsDefault && (
          <div className="amp-prompt-default-warning" role="alert">
            <span className="amp-prompt-default-warning-icon" aria-hidden="true">⚠</span>
            <div>
              <strong>이 프롬프트는 [기본] 프롬프트입니다.</strong>
              <div>여기서 수정하면 이 role 의 default 를 사용하는 <b>모든 채널의 활성 set / 신규 생성 set</b> 에 영향이 갑니다. 채널 전용 변경을 원하면 [Prompts] 라이브러리에서 복사본을 만들고 [Prompt Sets] 에서 그 set 을 매핑하세요.</div>
            </div>
          </div>
        )}

        {tab === 'edit' && (
          <div className="amp-prompt-edit">
            {loading ? (
              <div className="amp-prompt-loading">불러오는 중...</div>
            ) : (
              <>
                <label className="amp-prompt-field">
                  <span className="amp-prompt-field-label">system prompt</span>
                  <textarea
                    className="amp-prompt-textarea"
                    value={system}
                    onChange={(e) => setSystem(e.target.value)}
                    spellCheck={false}
                  />
                </label>
                <label className="amp-prompt-field">
                  <span className="amp-prompt-field-label">user prompt</span>
                  <textarea
                    className="amp-prompt-textarea"
                    value={user}
                    onChange={(e) => setUser(e.target.value)}
                    spellCheck={false}
                  />
                </label>

                <details className="amp-prompt-advanced">
                  <summary>고급 파라미터 (LLM body merge)</summary>
                  <p className="amp-prompt-advanced-hint">
                    빈 값은 override 없음 = 엔드포인트 기본값/코드 fallback 사용.
                    여기서 지정한 값은 이 prompt 의 LLM 호출 body 에 최우선 적용됩니다.
                    <br />보호 키 (model / messages / stream) 는 무시됩니다.
                  </p>

                  <div className="amp-prompt-param-row">
                    <label className="amp-prompt-param-field">
                      <span>temperature</span>
                      <input
                        type="number"
                        value={paramTemperature}
                        onChange={(e) => setParamTemperature(e.target.value)}
                        min="0" max="2" step="0.1"
                        placeholder="0 ~ 2"
                      />
                    </label>
                    <label className="amp-prompt-param-field">
                      <span>max_tokens</span>
                      <input
                        type="number"
                        value={paramMaxTokens}
                        onChange={(e) => setParamMaxTokens(e.target.value)}
                        min="0" step="1"
                        placeholder="예: 500"
                      />
                    </label>
                    <label className="amp-prompt-param-field">
                      <span>top_p</span>
                      <input
                        type="number"
                        value={paramTopP}
                        onChange={(e) => setParamTopP(e.target.value)}
                        min="0" max="1" step="0.05"
                        placeholder="0 ~ 1"
                      />
                    </label>
                  </div>

                  <label className="amp-prompt-param-field">
                    <span>response_format</span>
                    <select
                      value={paramResponseFormat}
                      onChange={(e) => setParamResponseFormat(e.target.value)}
                    >
                      <option value="none">없음 (기본)</option>
                      <option value="json_object">json_object</option>
                      <option value="json_schema">json_schema</option>
                    </select>
                  </label>

                  {paramResponseFormat === 'json_schema' && (
                    <label className="amp-prompt-param-field">
                      <span>JSON Schema</span>
                      <textarea
                        value={paramJsonSchema}
                        onChange={(e) => setParamJsonSchema(e.target.value)}
                        rows={5}
                        placeholder={'{\n  "name": "result",\n  "schema": { "type": "object", ... }\n}'}
                        spellCheck={false}
                      />
                    </label>
                  )}

                  <label className="amp-prompt-param-field">
                    <span>extra (JSON 객체)</span>
                    <textarea
                      value={paramExtra}
                      onChange={(e) => setParamExtra(e.target.value)}
                      rows={3}
                      placeholder={'{\n  "seed": 42,\n  "frequency_penalty": 0.3\n}'}
                      spellCheck={false}
                    />
                  </label>
                </details>

                <div className="amp-prompt-actions">
                  {savedAt && (
                    <span className="amp-prompt-saved-msg">
                      저장됨 · {new Date(savedAt).toLocaleTimeString('ko-KR')}
                    </span>
                  )}
                  <button
                    type="button"
                    className="amp-prompt-save-btn"
                    onClick={handleSave}
                    disabled={saving}
                  >{saving ? '저장 중...' : '저장'}</button>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div className="amp-prompt-history">
            {historyLoading ? (
              <div className="amp-prompt-loading">불러오는 중...</div>
            ) : historyError ? (
              <div className="amp-prompt-error">{historyError}</div>
            ) : history.length === 0 ? (
              <div className="amp-prompt-empty">변경 이력 없음</div>
            ) : (
              <ul className="amp-prompt-history-list">
                {history.map((it) => (
                  <li key={it.id} className="amp-prompt-history-row">
                    <div className="amp-prompt-history-meta">
                      <span className="amp-prompt-history-ts">#{it.revision_no} · {it.changed_at ? new Date(it.changed_at).toLocaleString('ko-KR') : '-'}</span>
                      <span className="amp-prompt-history-who" title={it.changed_by || ''}>
                        {it.changed_by_name || (it.changed_by ? it.changed_by.slice(0, 8) + '…' : '-')}
                      </span>
                    </div>
                    <details className="amp-prompt-history-diff">
                      <summary>이 revision 값 보기</summary>
                      <div className="amp-prompt-diff-block">
                        <div className="amp-prompt-diff-label">system_prompt</div>
                        <pre className="amp-prompt-diff-before">{it.system_prompt || '(빈 값)'}</pre>
                      </div>
                      <div className="amp-prompt-diff-block">
                        <div className="amp-prompt-diff-label">user_prompt</div>
                        <pre className="amp-prompt-diff-after">{it.user_prompt || '(빈 값)'}</pre>
                      </div>
                      <div className="amp-prompt-diff-block">
                        <div className="amp-prompt-diff-label">params</div>
                        <pre>{JSON.stringify(it.params ?? {}, null, 2)}</pre>
                      </div>
                    </details>
                    <div className="amp-prompt-history-actions">
                      <button
                        type="button"
                        className="amp-prompt-history-restore-btn"
                        onClick={() => handleRestore(it)}
                        title="이 revision 의 값을 편집 폼에 채워서 그대로 [저장] 하면 새 revision 으로 기록"
                      >이 시점으로 복원</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
