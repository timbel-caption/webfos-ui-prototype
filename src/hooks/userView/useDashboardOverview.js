import { useState, useEffect, useCallback } from 'react'
import { fetchMyDashboardOverview } from '../../api/scheduleApi'

const EMPTY_BUCKET = { count: 0, minutes: 0, amount: 0 }
const EMPTY_OVERVIEW = {
  next_broadcast: null,
  following_broadcast: null,
  this_month: EMPTY_BUCKET,
  last_month: EMPTY_BUCKET,
  cumulative: EMPTY_BUCKET,
}

/**
 * 작업자 대시보드용 overview 훅.
 * 이번 달 / 지난 달 / 누적 활동·예상 정산액 + 다음 방송을 가져온다.
 * weekOffset 같은 페이지 탐색 상태와 독립적이므로 별도 hook 으로 분리.
 */
export function useDashboardOverview(userId) {
  const [overview, setOverview] = useState(EMPTY_OVERVIEW)
  const [loading, setLoading] = useState(false)

  const fetchOverview = useCallback(async () => {
    if (!userId) {
      setOverview(EMPTY_OVERVIEW)
      return
    }
    setLoading(true)
    try {
      const data = await fetchMyDashboardOverview()
      setOverview({
        next_broadcast: data.next_broadcast || null,
        following_broadcast: data.following_broadcast || null,
        this_month: data.this_month || EMPTY_BUCKET,
        last_month: data.last_month || EMPTY_BUCKET,
        cumulative: data.cumulative || EMPTY_BUCKET,
      })
    } catch (err) {
      console.error('대시보드 overview 조회 실패:', err)
      setOverview(EMPTY_OVERVIEW)
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    fetchOverview()
  }, [fetchOverview])

  return { overview, loading, refresh: fetchOverview }
}
