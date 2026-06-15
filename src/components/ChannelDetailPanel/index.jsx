import { useState } from 'react'
import { getChannelLogo } from '../../assets/channelLogos'
import './styles.css'

function ChannelDetailPanel({ channel, onClose, onEdit, onDelete }) {
  const [activeTab, setActiveTab] = useState('main')

  const logoSrc = getChannelLogo(channel.logo_url)

  return (
    <div className="channel-detail-panel">
      <div className="cdp-header">
        <div className="cdp-header-title">
          {logoSrc && <img src={logoSrc} alt="" className="cdp-logo" />}
          <h2>{channel.name}</h2>
        </div>
        <button className="cdp-btn-close" onClick={onClose}>&times;</button>
      </div>

      <div className="cdp-tabs">
        <button
          className={`cdp-tab ${activeTab === 'main' ? 'active' : ''}`}
          onClick={() => setActiveTab('main')}
        >
          메인
        </button>
        <button
          className={`cdp-tab ${activeTab === 'backup' ? 'active' : ''}`}
          onClick={() => setActiveTab('backup')}
        >
          예비
        </button>
      </div>

      <div className="cdp-body">
        {activeTab === 'main' ? (
          <div className="cdp-section">
            <div className="cdp-info-row">
              <span className="cdp-label">Signaling WS URL</span>
              <span className="cdp-value" title={channel.signaling_ws_url_main || ''}>
                {channel.signaling_ws_url_main || (channel.source_type === 'whip' ? '(자동 생성)' : '-')}
              </span>
            </div>
            <div className="cdp-info-row">
              <span className="cdp-label">Signaling HTTP URL</span>
              <span className="cdp-value" title={channel.signaling_http_url_main || ''}>
                {channel.signaling_http_url_main || '-'}
              </span>
            </div>
            <div className="cdp-info-row">
              <span className="cdp-label">Access Code</span>
              <span className="cdp-value" title={channel.access_code_main || ''}>
                {channel.access_code_main || '-'}
              </span>
            </div>
            <div className="cdp-info-row">
              <span className="cdp-label">자막 URL</span>
              <span className="cdp-value" title={channel.caption_url_main || ''}>
                {channel.caption_url_main || '-'}
              </span>
            </div>
          </div>
        ) : (
          <div className="cdp-section">
            <div className="cdp-info-row">
              <span className="cdp-label">Signaling WS URL</span>
              <span className="cdp-value" title={channel.signaling_ws_url_backup || ''}>
                {channel.signaling_ws_url_backup || '-'}
              </span>
            </div>
            <div className="cdp-info-row">
              <span className="cdp-label">Signaling HTTP URL</span>
              <span className="cdp-value" title={channel.signaling_http_url_backup || ''}>
                {channel.signaling_http_url_backup || '-'}
              </span>
            </div>
            <div className="cdp-info-row">
              <span className="cdp-label">Access Code</span>
              <span className="cdp-value" title={channel.access_code_backup || ''}>
                {channel.access_code_backup || '-'}
              </span>
            </div>
            <div className="cdp-info-row">
              <span className="cdp-label">자막 URL</span>
              <span className="cdp-value" title={channel.caption_url_backup || ''}>
                {channel.caption_url_backup || '-'}
              </span>
            </div>
          </div>
        )}

        <div className="cdp-section">
          <h3>기본 정보</h3>
          <div className="cdp-info-row">
            <span className="cdp-label">코드</span>
            <span className="cdp-value cdp-mono">{channel.code}</span>
          </div>
          <div className="cdp-info-row">
            <span className="cdp-label">송출 유형</span>
            <span className="cdp-value">{channel.channel_type || '-'}</span>
          </div>
          <div className="cdp-info-row">
            <span className="cdp-label">소스 유형</span>
            <span className="cdp-value">
              <span className={`source-type-badge source-type-${channel.source_type || 'hls'}`}>
                {(channel.source_type || 'hls').toUpperCase()}
              </span>
            </span>
          </div>
          <div className="cdp-info-row">
            <span className="cdp-label">상태</span>
            <span className="cdp-value">
              <span className={`status-badge ${channel.is_active ? 'active' : 'inactive'}`}>
                {channel.is_active ? '활성' : '비활성'}
              </span>
            </span>
          </div>
          {channel.description && (
            <div className="cdp-info-row">
              <span className="cdp-label">설명</span>
              <span className="cdp-value">{channel.description}</span>
            </div>
          )}
        </div>
      </div>

      <div className="cdp-footer">
        <button className="btn btn-secondary" onClick={() => onEdit(channel)}>수정</button>
        <button className="btn btn-danger" onClick={() => onDelete(channel)}>삭제</button>
      </div>
    </div>
  )
}

export default ChannelDetailPanel
