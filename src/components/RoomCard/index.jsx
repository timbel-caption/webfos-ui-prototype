import './styles.css'
import { getChannelLogo } from '../../assets/channelLogos'

function getMainStatus(channel) {
  const main = channel.live_status?.find(s => s.variant === 'main')
  if (!main || !main.is_room_active) return 'offline'
  if (main.num_participants > 0) return 'live'
  return 'standby'
}

const STATUS_LABEL = {
  live: '방송중',
  standby: '대기',
  offline: '오프라인',
}

function RoomCard({ channel, isSelected, onClick }) {
  const status = getMainStatus(channel)
  const hasActiveRoom = status !== 'offline'

  return (
    <div
      className={`room-card ${isSelected ? 'selected' : ''} ${!channel.is_active ? 'inactive' : ''}`}
      onClick={hasActiveRoom ? onClick : undefined}
      style={{ cursor: hasActiveRoom ? 'pointer' : 'default' }}
    >
      <div className="room-card-header">
        <div className="channel-title">
          {channel.logo_url && getChannelLogo(channel.logo_url) && (
            <img className="channel-logo" src={getChannelLogo(channel.logo_url)} alt="" />
          )}
          <h3 className="room-name">{channel.name}</h3>
        </div>
        <span className={`room-status ${status}`}>
          {STATUS_LABEL[status]}
        </span>
      </div>

      <div className="room-card-body">
        <div className="room-info">
          <div className="info-item">
            <span className="info-label">코드</span>
            <span className="info-value">{channel.code}</span>
          </div>
          <div className="info-item">
            <span className="info-label">소스</span>
            <span className="info-value">{(channel.source_type || 'hls').toUpperCase()}</span>
          </div>
          <div className="info-item">
            <span className="info-label">참가자</span>
            <span className="info-value">{channel.total_participants}명</span>
          </div>
        </div>
      </div>

      <div className="room-card-footer">
        <button className="btn-detail" disabled={!hasActiveRoom}>
          {hasActiveRoom ? '상세 보기' : '오프라인'}
        </button>
      </div>
    </div>
  )
}

export default RoomCard
