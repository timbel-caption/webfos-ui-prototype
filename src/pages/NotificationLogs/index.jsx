import './styles.css';
import { useState, useEffect } from 'react';
import { useNotificationLogs } from '../../hooks/useNotificationLogs';
import { getNotificationLogDispatches } from '../../services/adminApi';

const PRESETS = [
  { label: '1시간', hours: 1 },
  { label: '24시간', hours: 24 },
  { label: '7일', hours: 24 * 7 },
  { label: '30일', hours: 24 * 30 },
];

function isoNowMinus(hours) {
  return new Date(Date.now() - hours * 3600_000).toISOString();
}

function levelBadgeClass(level) {
  if (level === 'CRITICAL') return 'nl-level-badge nl-level-critical';
  if (level === 'ERROR')    return 'nl-level-badge nl-level-error';
  if (level === 'WARN')     return 'nl-level-badge nl-level-warn';
  if (level === 'NOTICE')   return 'nl-level-badge nl-level-notice';
  return 'nl-level-badge nl-level-info'; // INFO or unknown
}

function methodLabel(method) {
  if (method === 1) return '알림톡';
  if (method === 2) return '데스크탑앱';
  if (method === 3) return '웹 토스트';
  return `unknown(${method})`;
}

function toLocalInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function NotificationLogs() {
  const {
    meta, filters, setFilters,
    page, setPage,
    pageSize, setPageSize,
    items, total, loading, error, refresh,
  } = useNotificationLogs();

  const [tagInput, setTagInput] = useState((filters.tags || []).join(', '));
  const [detail, setDetail] = useState(null);
  const [dispatchList, setDispatchList] = useState([]);
  const [dispatchLoading, setDispatchLoading] = useState(false);

  useEffect(() => {
    if (!detail) { setDispatchList([]); return; }
    setDispatchLoading(true);
    getNotificationLogDispatches(detail.id)
      .then((list) => setDispatchList(list))
      .catch(() => setDispatchList([]))
      .finally(() => setDispatchLoading(false));
  }, [detail]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const channelName = (code) => {
    if (!code) return '—';
    const ch = meta.channels.find((c) => c.code === code);
    return ch?.name || code;
  };

  const userLabel = (user) => {
    if (!user) return null;
    return `${user.name} (${user.login_id})`;
  };

  const toggleArrayValue = (arr, value) => {
    const set = new Set(arr);
    if (set.has(value)) set.delete(value); else set.add(value);
    return Array.from(set);
  };

  const applyPreset = (hours) => {
    setFilters({
      ...filters,
      from: isoNowMinus(hours),
      to: new Date().toISOString(),
    });
  };

  const onApply = () => {
    const tags = tagInput.split(',').map((s) => s.trim()).filter(Boolean);
    setFilters({ ...filters, tags });
  };

  const onReset = () => {
    setTagInput('');
    setFilters({
      from: isoNowMinus(24),
      to: new Date().toISOString(),
      types: [],
      levels: [],
      channel_code: '',
      tags: [],
    });
  };

  const formatTs = (iso) => {
    try { return new Date(iso).toLocaleString('ko-KR'); } catch { return iso; }
  };

  return (
    <div className="notification-logs-page">
      <div className="nl-header">
        <h1>알림 로그</h1>
        <div className="nl-header-actions">
          <span className="nl-total">총 {total.toLocaleString()} 건</span>
          <button className="nl-btn nl-btn-ghost" onClick={refresh} disabled={loading}>
            {loading ? '불러오는 중…' : '새로고침'}
          </button>
        </div>
      </div>

      <div className="nl-filter-card">
        <div className="nl-filter-row">
          <span className="nl-label">시간범위</span>
          <div className="nl-preset-group">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="nl-preset-btn"
                onClick={() => applyPreset(p.hours)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <input
            type="datetime-local"
            className="nl-input"
            value={toLocalInputValue(filters.from)}
            onChange={(e) => setFilters({ ...filters, from: new Date(e.target.value).toISOString() })}
          />
          <span className="nl-date-sep">~</span>
          <input
            type="datetime-local"
            className="nl-input"
            value={toLocalInputValue(filters.to)}
            onChange={(e) => setFilters({ ...filters, to: new Date(e.target.value).toISOString() })}
          />

          <span className="nl-label">채널</span>
          <select
            className="nl-select"
            value={filters.channel_code}
            onChange={(e) => setFilters({ ...filters, channel_code: e.target.value })}
          >
            <option value="">전체 채널</option>
            {meta.channels.map((c) => (
              <option key={c.code} value={c.code}>{c.code} · {c.name}</option>
            ))}
          </select>

          <span className="nl-label">태그</span>
          <input
            type="text"
            className="nl-input nl-input-tag"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') onApply(); }}
            placeholder="콤마로 구분 (예: urgent, ch5) — AND 조건"
          />
        </div>

        <div className="nl-filter-row">
          <span className="nl-label">유형</span>
          <div className="nl-chip-group">
            {meta.types.map((t) => {
              const checked = filters.types.includes(t.code);
              return (
                <label key={t.code} className={`nl-chip${checked ? ' checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setFilters({ ...filters, types: toggleArrayValue(filters.types, t.code) })}
                  />
                  {t.label}
                </label>
              );
            })}
          </div>

          <span className="nl-label">등급</span>
          <div className="nl-chip-group">
            {meta.levels.map((l) => {
              const checked = filters.levels.includes(l.code);
              return (
                <label key={l.code} className={`nl-chip${checked ? ' checked' : ''}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setFilters({ ...filters, levels: toggleArrayValue(filters.levels, l.code) })}
                  />
                  {l.code} ({l.label})
                </label>
              );
            })}
          </div>

          <div className="nl-actions-end">
            <button className="nl-btn nl-btn-ghost" onClick={onReset}>초기화</button>
            <button className="nl-btn nl-btn-primary" onClick={onApply}>조회</button>
          </div>
        </div>
      </div>

      {error && <div className="nl-error">{error}</div>}

      <div className="nl-table-wrap">
        <div className="nl-table-scroll">
          <table className="nl-table">
            <thead>
              <tr>
                <th style={{ width: 170 }}>시각</th>
                <th style={{ width: 70 }}>등급</th>
                <th style={{ width: 140 }}>유형</th>
                <th style={{ width: 100 }}>채널</th>
                <th>내용</th>
                <th style={{ width: 180 }}>태그</th>
                <th style={{ width: 80 }}>출처</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} onClick={() => setDetail(r)}>
                  <td className="nl-cell-ts">{formatTs(r.created_at)}</td>
                  <td><span className={levelBadgeClass(r.level)}>{r.level}</span></td>
                  <td><span className="nl-type-badge">{meta.types.find((t) => t.code === r.type)?.label || r.type}</span></td>
                  <td className="nl-cell-channel">{channelName(r.channel_code)}</td>
                  <td className="nl-cell-note">{r.note || '—'}</td>
                  <td>
                    {(r.tags || []).map((t) => <span key={t} className="nl-tag-chip">{t}</span>)}
                    {(r.tags || []).length === 0 && <span style={{ color: 'var(--text-tertiary)' }}>—</span>}
                  </td>
                  <td className="nl-cell-source">{r.source}</td>
                </tr>
              ))}
              {!loading && items.length === 0 && (
                <tr><td colSpan={7} className="nl-empty">조회 결과가 없습니다</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="nl-pagination">
        <select
          className="nl-select"
          value={pageSize}
          onChange={(e) => { setPageSize(parseInt(e.target.value, 10)); setPage(1); }}
          style={{ minWidth: 110 }}
        >
          {[25, 50, 100, 200].map((n) => <option key={n} value={n}>{n}건 / 페이지</option>)}
        </select>
        <div className="nl-pagination-controls">
          <button className="nl-btn nl-btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>이전</button>
          <span className="nl-page-info">{page} / {totalPages}</span>
          <button className="nl-btn nl-btn-ghost" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>다음</button>
        </div>
      </div>

      {detail && (
        <div className="modal-overlay" onClick={() => setDetail(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">알림 로그 상세</div>
            <dl className="nl-detail-body">
              <dt>시각</dt><dd>{formatTs(detail.created_at)}</dd>
              <dt>등급</dt><dd><span className={levelBadgeClass(detail.level)}>{detail.level}</span></dd>
              <dt>유형</dt><dd><span className="nl-type-badge">{meta.types.find((t) => t.code === detail.type)?.label || detail.type}</span></dd>
              <dt>채널</dt><dd className="nl-cell-channel">{channelName(detail.channel_code)}</dd>
              <dt>출처</dt><dd>{detail.source}</dd>
              <dt>작성자</dt><dd>{userLabel(detail.created_by_user) || (detail.created_by ? detail.created_by : '—')}</dd>
              <dt>태그</dt>
              <dd>
                {(detail.tags || []).map((t) => <span key={t} className="nl-tag-chip">{t}</span>)}
                {(detail.tags || []).length === 0 && '—'}
              </dd>
              <dt>알림 로그 ID</dt><dd className="nl-cell-channel">{detail.id}</dd>
              <div className="nl-detail-section-label">내용</div>
              <pre className="nl-detail-note">{detail.note || '(없음)'}</pre>
            </dl>
            <div className="dispatches-section">
              <b>발송 이력</b>
              {dispatchLoading && <div>로딩 중...</div>}
              {!dispatchLoading && dispatchList.length === 0 && (
                <div className="empty">발송 시도 없음 (recipients 없음 또는 channels 비활성)</div>
              )}
              {!dispatchLoading && dispatchList.length > 0 && (
                <table className="dispatches-table">
                  <thead>
                    <tr><th>시각</th><th>방법</th><th>수신자</th><th>결과</th></tr>
                  </thead>
                  <tbody>
                    {dispatchList.map((d) => (
                      <tr key={d.id}>
                        <td>{new Date(d.dispatched_at).toLocaleString('ko-KR')}</td>
                        <td>{methodLabel(d.method)}</td>
                        <td>{userLabel(d.recipient) || (d.recipient_user_id ? d.recipient_user_id : '전체 발송')}</td>
                        <td>{d.success ? '✓ 성공' : `✗ 실패${d.error_message ? ` (${d.error_message})` : ''}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="modal-actions">
              <button className="nl-btn nl-btn-ghost" onClick={() => setDetail(null)}>닫기</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
