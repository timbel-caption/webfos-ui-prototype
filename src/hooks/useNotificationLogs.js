// client/src/hooks/useNotificationLogs.js
import { useCallback, useEffect, useState } from 'react';
import { getNotificationLogs, getNotificationLogMeta } from '../services/adminApi';
import { useAuth } from '../contexts/AuthContext';

const DEFAULT_PAGE_SIZE = 50;

function defaultRange() {
  const to = new Date();
  const from = new Date(to.getTime() - 24 * 60 * 60 * 1000);
  return { from: from.toISOString(), to: to.toISOString() };
}

export function useNotificationLogs() {
  const { logout } = useAuth();
  const [meta, setMeta] = useState({ types: [], levels: [], channels: [] });
  const [filters, setFiltersState] = useState({
    ...defaultRange(),
    types: [],
    levels: [],
    channel_code: '',
    tags: [],
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // meta 한 번 로드
  useEffect(() => {
    let cancelled = false;
    getNotificationLogMeta()
      .then((m) => { if (!cancelled) setMeta(m); })
      .catch((e) => {
        if (e?.message === 'UNAUTHORIZED') { logout(); return; }
        if (!cancelled) setError(e?.message || '메타 로드 실패');
      });
    return () => { cancelled = true; };
  }, [logout]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = {
        from: filters.from,
        to: filters.to,
        types: filters.types,
        levels: filters.levels,
        channel_code: filters.channel_code || undefined,
        tags: filters.tags,
        page,
        page_size: pageSize,
      };
      const res = await getNotificationLogs(q);
      setData({ items: res.items, total: res.total });
    } catch (e) {
      if (e?.message === 'UNAUTHORIZED') { logout(); return; }
      setError(e?.message || '조회 실패');
    } finally {
      setLoading(false);
    }
  }, [filters, page, pageSize, logout]);

  useEffect(() => { refresh(); }, [refresh]);

  const setFilters = useCallback((next) => {
    setFiltersState(next);
    setPage(1);
  }, []);

  return {
    meta,
    filters,
    setFilters,
    page,
    setPage,
    pageSize,
    setPageSize,
    items: data.items,
    total: data.total,
    loading,
    error,
    refresh,
  };
}
