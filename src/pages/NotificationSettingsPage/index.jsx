import './styles.css'
import { useEffect, useState } from 'react'
import { useNotificationSettings } from '../../hooks/useNotificationSettings'
import { useToast } from '../../contexts/ToastContext'

export default function NotificationSettingsPage() {
  const { settings, candidates, loading, error, saveRecipients, saveLevelChannels } = useNotificationSettings()
  const { showToast } = useToast()

  const [draftRecipients, setDraftRecipients] = useState([])
  const [draftLevelChannels, setDraftLevelChannels] = useState({})

  useEffect(() => {
    setDraftRecipients(settings.recipients || [])
    setDraftLevelChannels(settings.level_channels || {})
  }, [settings])

  const toggleRecipient = (userId) => {
    setDraftRecipients((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    )
  }

  const toggleChannel = (level, channel) => {
    setDraftLevelChannels((prev) => {
      const row = prev[level] ?? { alimtalk: false, desktop: false, webtoast: false }
      return { ...prev, [level]: { ...row, [channel]: !row[channel] } }
    })
  }

  const onSaveRecipients = async () => {
    try {
      await saveRecipients(draftRecipients)
      showToast('수신자 저장됨', 'success')
    } catch {}
  }

  const onSaveLevelChannels = async () => {
    const arr = (settings.levels || []).map((lv) => ({
      level: lv.code,
      enable_alimtalk: !!draftLevelChannels[lv.code]?.alimtalk,
      enable_desktop: !!draftLevelChannels[lv.code]?.desktop,
      enable_webtoast: !!draftLevelChannels[lv.code]?.webtoast,
    }))
    try {
      await saveLevelChannels(arr)
      showToast('등급별 알림 채널 저장됨', 'success')
    } catch {}
  }

  return (
    <div className="notif-settings-page">
      <h2 className="page-title">알림 설정</h2>
      {error && <div className="form-error">{error}</div>}

      <section className="notif-section">
        <h3>알림 수신자 (알림톡 전용)</h3>
        <p className="hint">
          알림톡으로 알림을 받을 admin 계정을 선택하세요. 웹/데스크탑 알림은 접속된 모든 admin 이 받습니다.
        </p>
        <div className="recipient-list">
          {candidates.map((c) => (
            <label key={c.id} className="recipient-row">
              <input
                type="checkbox"
                checked={draftRecipients.includes(c.id)}
                onChange={() => toggleRecipient(c.id)}
              />
              <span className="recipient-label">{c.name} ({c.login_id})</span>
            </label>
          ))}
          {candidates.length === 0 && <div className="empty">활성 admin 이 없습니다</div>}
        </div>
        <div className="section-actions">
          <button className="btn btn-primary" onClick={onSaveRecipients} disabled={loading}>저장</button>
        </div>
      </section>

      <section className="notif-section">
        <h3>등급별 알림 채널</h3>
        <p className="hint">level 별로 어떤 채널로 알림을 보낼지 선택합니다. (중복 선택 가능)</p>
        <table className="level-channels-table">
          <thead>
            <tr>
              <th>등급</th>
              <th>알림톡</th>
              <th>데스크탑앱</th>
              <th>웹 토스트</th>
            </tr>
          </thead>
          <tbody>
            {(settings.levels || []).map((lv) => {
              const row = draftLevelChannels[lv.code] ?? { alimtalk: false, desktop: false, webtoast: false }
              return (
                <tr key={lv.code}>
                  <td>{lv.code} <span className="level-sub">({lv.label})</span></td>
                  <td><input type="checkbox" checked={row.alimtalk} onChange={() => toggleChannel(lv.code, 'alimtalk')} /></td>
                  <td><input type="checkbox" checked={row.desktop} onChange={() => toggleChannel(lv.code, 'desktop')} /></td>
                  <td><input type="checkbox" checked={row.webtoast} onChange={() => toggleChannel(lv.code, 'webtoast')} /></td>
                </tr>
              )
            })}
            {(settings.levels || []).length === 0 && (
              <tr><td colSpan={4} className="empty">common_codes 의 NOTIFICATION_LEVEL group 이 비어있습니다</td></tr>
            )}
          </tbody>
        </table>
        <div className="section-actions">
          <button className="btn btn-primary" onClick={onSaveLevelChannels} disabled={loading}>저장</button>
        </div>
      </section>
    </div>
  )
}
