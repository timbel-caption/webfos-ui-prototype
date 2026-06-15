// 공용 장애 알림 패널. 시스템 탭과 송출 탭에서 동일하게 재활용.
// Redis buffer (DB flush 전) 의 실시간 알림만 표시.
//   - 마운트 시 1회 GET /api/notification-logs/buffer
//   - useNotificationStream 이 window CustomEvent 'webfos:notification' 으로 fanout 한
//     event 를 listen → 즉시 re-fetch (실시간성 + Redis 만 보장)
//
// localStorage 키:
//   webfos:faults:filter       — { channels: string[], types: string[] }  (빈 배열 = 전체)
//   webfos:faults:level-colors — { INFO, NOTICE, WARN, ERROR, CRITICAL: '#rrggbb' }
//   webfos:faults:type-meta    — [{ code, label }]  유형 코드→한글 라벨 캐시 (common_codes NOTIFICATION_TYPE)
//   webfos:faults:channel-meta — [{ code, name }]   채널 코드→이름 캐시
//
// mount 시 캐시 비어있을 때만 1회 fetch:
//   - type meta    → /api/common-codes/NOTIFICATION_TYPE (공통코드)
//   - channel meta → /api/notification-logs/meta (channels 만 사용)
// 이후엔 캐시 사용 (실시간 fetch X). 캐시 무효화는 사용자가 localStorage 직접 비우거나
// 별도 갱신 트리거 필요 (현재 없음 — 명세상 의도된 정책).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchCodesByGroup,
  getNotificationBuffer,
  getNotificationLogMeta,
} from "../../../services/adminApi";
import { useAuth } from "../../../contexts/AuthContext";
import DashboardSection from "./DashboardSection";

const LIMIT = 50;

const STORAGE_KEYS = {
  filter: "webfos:faults:filter",
  levelColors: "webfos:faults:level-colors",
  typeMeta: "webfos:faults:type-meta",
  channelMeta: "webfos:faults:channel-meta",
};

const LEVEL_ORDER = ["INFO", "NOTICE", "WARN", "ERROR", "CRITICAL"];

const DEFAULT_LEVEL_COLORS = {
  INFO: "#94a3b8",
  NOTICE: "#a78bfa",
  WARN: "#f59e0b",
  ERROR: "#ef4444",
  CRITICAL: "#b91c1c",
};

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota 초과 등 무시 — 다음 변경에서 재시도.
  }
}

function fmtTime(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    // toLocaleTimeString 은 환경/로케일에 따라 '오후 3:45:30' 형태로 떨어질 수 있어
    // 직접 24h HH:MM:SS 로 강제 포맷.
    const pad = (n) => String(n).padStart(2, "0");
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  } catch {
    return iso;
  }
}

export default function FaultsPanel({ minHeight }) {
  const { user } = useAuth();
  const isAdmin = user?.role_code === "admin";

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [filter, setFilter] = useState(() =>
    loadJSON(STORAGE_KEYS.filter, { channels: [], types: [] }),
  );
  const [levelColors, setLevelColors] = useState(() => ({
    ...DEFAULT_LEVEL_COLORS,
    ...loadJSON(STORAGE_KEYS.levelColors, {}),
  }));
  const [typeMeta, setTypeMeta] = useState(() =>
    loadJSON(STORAGE_KEYS.typeMeta, []),
  );
  const [channelMeta, setChannelMeta] = useState(() =>
    loadJSON(STORAGE_KEYS.channelMeta, []),
  );

  const [showFilter, setShowFilter] = useState(false);
  const [showColors, setShowColors] = useState(false);
  const panelRef = useRef(null);

  useEffect(() => {
    saveJSON(STORAGE_KEYS.filter, filter);
  }, [filter]);
  useEffect(() => {
    saveJSON(STORAGE_KEYS.levelColors, levelColors);
  }, [levelColors]);

  const refresh = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getNotificationBuffer(LIMIT);
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (e) {
      setError(e?.message || "알림 로드 실패");
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  // 마운트: type/channel meta 캐시 비어있으면 1회 fetch
  //   - type meta    → 공통코드 NOTIFICATION_TYPE 그룹
  //   - channel meta → /api/notification-logs/meta 의 channels
  useEffect(() => {
    if (!isAdmin) return;
    const needTypeMeta = !Array.isArray(typeMeta) || typeMeta.length === 0;
    const needChannelMeta =
      !Array.isArray(channelMeta) || channelMeta.length === 0;
    if (!needTypeMeta && !needChannelMeta) return;
    let cancelled = false;

    if (needTypeMeta) {
      fetchCodesByGroup("NOTIFICATION_TYPE")
        .then((res) => {
          if (cancelled) return;
          const codes = Array.isArray(res?.codes) ? res.codes : [];
          const next = codes
            .filter((c) => c.is_active)
            .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
            .map((c) => ({ code: c.code_value, label: c.code_label }));
          setTypeMeta(next);
          saveJSON(STORAGE_KEYS.typeMeta, next);
        })
        .catch(() => {
          /* 실패 시 fallback — code 그대로 노출 */
        });
    }

    if (needChannelMeta) {
      getNotificationLogMeta()
        .then((m) => {
          if (cancelled) return;
          if (Array.isArray(m?.channels)) {
            const next = m.channels.map((c) => ({
              code: c.code,
              name: c.name,
            }));
            setChannelMeta(next);
            saveJSON(STORAGE_KEYS.channelMeta, next);
          }
        })
        .catch(() => {
          /* 실패 시 fallback — channel_code 그대로 노출 */
        });
    }

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  // 마운트 + window event 발생 시 즉시 re-fetch
  useEffect(() => {
    refresh();
    const onEvent = () => refresh();
    window.addEventListener("webfos:notification", onEvent);
    return () => window.removeEventListener("webfos:notification", onEvent);
  }, [refresh]);

  // popover 외부 클릭 시 닫기
  useEffect(() => {
    if (!showFilter && !showColors) return;
    const onDocClick = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setShowFilter(false);
        setShowColors(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [showFilter, showColors]);

  const typeLabelMap = useMemo(() => {
    const m = new Map();
    for (const t of typeMeta || []) m.set(t.code, t.label);
    return m;
  }, [typeMeta]);

  const channelNameMap = useMemo(() => {
    const m = new Map();
    for (const c of channelMeta || []) m.set(c.code, c.name);
    return m;
  }, [channelMeta]);

  const filtered = useMemo(() => {
    const fChannels = filter?.channels || [];
    const fTypes = filter?.types || [];
    if (fChannels.length === 0 && fTypes.length === 0) return items;
    return items.filter((it) => {
      if (fTypes.length && !fTypes.includes(it.type)) return false;
      if (fChannels.length) {
        if (!it.channel_code) return false;
        if (!fChannels.includes(it.channel_code)) return false;
      }
      return true;
    });
  }, [items, filter]);

  const toggleArr = (arr, v) =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

  const hasActiveFilter =
    (filter?.channels?.length || 0) + (filter?.types?.length || 0) > 0;

  const isEmpty = filtered.length === 0;
  return (
    <section
      ref={panelRef}
      className="wrm-system-faults"
      style={minHeight ? { minHeight } : undefined}
    >
      <header className="wrm-system-faults-head">
        <div className="wrm-system-faults-title">
          <span>장애 알림</span>
          <span className="wrm-system-faults-count">({filtered.length})</span>
        </div>
        <div className="wrm-fault-toolbar">
          <button
            type="button"
            className={`wrm-fault-tool-btn${showFilter ? " active" : ""}${hasActiveFilter ? " has-dot" : ""}`}
            onClick={() => {
              setShowFilter((v) => !v);
              setShowColors(false);
            }}
            title="필터"
          >
            필터
          </button>
          <button
            type="button"
            className={`wrm-fault-tool-btn${showColors ? " active" : ""}`}
            onClick={() => {
              setShowColors((v) => !v);
              setShowFilter(false);
            }}
            title="등급별 색상"
          >
            색상
          </button>
        </div>
      </header>

      {showFilter && (
        <div className="wrm-fault-popover">
          <div className="wrm-fault-popover-section">
            <div className="wrm-fault-popover-title">채널</div>
            <div className="wrm-fault-popover-chips">
              {channelMeta.length === 0 && (
                <span className="wrm-fault-popover-empty">메타 캐시 없음</span>
              )}
              {channelMeta.map((c) => {
                const checked = filter.channels?.includes(c.code) ?? false;
                return (
                  <label
                    key={c.code}
                    className={`wrm-fault-chip${checked ? " checked" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setFilter((prev) => ({
                          ...prev,
                          channels: toggleArr(prev.channels || [], c.code),
                        }))
                      }
                    />
                    {c.name || c.code}
                  </label>
                );
              })}
            </div>
          </div>
          <div className="wrm-fault-popover-section">
            <div className="wrm-fault-popover-title">유형</div>
            <div className="wrm-fault-popover-chips">
              {typeMeta.length === 0 && (
                <span className="wrm-fault-popover-empty">메타 캐시 없음</span>
              )}
              {typeMeta.map((t) => {
                const checked = filter.types?.includes(t.code) ?? false;
                return (
                  <label
                    key={t.code}
                    className={`wrm-fault-chip${checked ? " checked" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setFilter((prev) => ({
                          ...prev,
                          types: toggleArr(prev.types || [], t.code),
                        }))
                      }
                    />
                    {t.label || t.code}
                  </label>
                );
              })}
            </div>
          </div>
          <div className="wrm-fault-popover-actions">
            <button
              type="button"
              className="wrm-fault-popover-btn"
              onClick={() => setFilter({ channels: [], types: [] })}
            >
              초기화
            </button>
          </div>
        </div>
      )}

      {showColors && (
        <div className="wrm-fault-popover">
          <div className="wrm-fault-popover-section">
            <div className="wrm-fault-popover-title">등급별 색상</div>
            <div className="wrm-fault-color-grid">
              {LEVEL_ORDER.map((lv) => (
                <div key={lv} className="wrm-fault-color-row">
                  <span
                    className="wrm-fault-color-bar"
                    style={{
                      background: levelColors[lv] || DEFAULT_LEVEL_COLORS[lv],
                    }}
                  />
                  <span className="wrm-fault-color-label">{lv}</span>
                  <input
                    type="color"
                    value={levelColors[lv] || DEFAULT_LEVEL_COLORS[lv]}
                    onChange={(e) =>
                      setLevelColors((prev) => ({
                        ...prev,
                        [lv]: e.target.value,
                      }))
                    }
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="wrm-fault-popover-actions">
            <button
              type="button"
              className="wrm-fault-popover-btn"
              onClick={() => setLevelColors({ ...DEFAULT_LEVEL_COLORS })}
            >
              기본값 복원
            </button>
          </div>
        </div>
      )}

      {error && <div className="form-error">{error}</div>}

      {isEmpty && !loading ? (
        <div className="wrm-dash-empty">감지된 장애가 없습니다</div>
      ) : (
        <ul className="wrm-system-faults-list">
          {filtered.map((it) => {
            const typeLabel = typeLabelMap.get(it.type) || it.type;
            const channelLabel = it.channel_code
              ? channelNameMap.get(it.channel_code) || it.channel_code
              : "";
            const barColor =
              levelColors[it.level] ||
              DEFAULT_LEVEL_COLORS[it.level] ||
              DEFAULT_LEVEL_COLORS.INFO;
            return (
              <li key={it.id} className="wrm-fault-row">
                <span
                  className="wrm-fault-bar"
                  style={{ background: barColor }}
                  title={it.level}
                />
                <span className="wrm-fault-time">{fmtTime(it.created_at)}</span>
                <span className="wrm-fault-type">{typeLabel}</span>
                <span className="wrm-fault-channel">{channelLabel}</span>
                <span className="wrm-fault-note" title={it.note || ""}>
                  {it.note || ""}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
