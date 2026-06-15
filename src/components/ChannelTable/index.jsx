import { getChannelLogo } from '../../assets/channelLogos'
import './styles.css'

function getChannelStatus(channel, waitingRoomStatuses = []) {
  const statuses = channel.live_status || []
  if (statuses.some(s => s.is_room_active && s.num_participants > 0)) return 'live'
  if (statuses.some(s => s.is_room_active)) return 'standby'
  const wr = waitingRoomStatuses.find(r => r.channelId === channel.id)
  if (wr && wr.participantCount > 0) return 'waiting'
  return 'offline'
}

const STATUS_LABEL = {
  live: '방송중',
  standby: '대기',
  waiting: '대기실',
  offline: '오프라인',
}

const STATUS_ICON = {
  live: '●',
  standby: '○',
  waiting: '◐',
  offline: '○',
}

function ChannelTable({ channels, waitingRoomStatuses = [], selectedChannelId, onClick }) {
  if (!channels || channels.length === 0) {
    return (
      <div className="empty-state">
        등록된 채널이 없습니다.
      </div>
    )
  }

  return (
    <div className="channel-table-wrapper">
      <table className="channel-table">
        <thead>
          <tr>
            <th className="col-logo"></th>
            <th className="col-name">채널명</th>
            <th className="col-code">코드</th>
            <th className="col-source">소스</th>
            <th className="col-status">상태</th>
            <th className="col-participants">참가자</th>
          </tr>
        </thead>
        <tbody>
          {channels.map((channel) => {
            const status = getChannelStatus(channel, waitingRoomStatuses)
            const isSelected = selectedChannelId === channel.id
            const wr = waitingRoomStatuses.find(r => r.channelId === channel.id)
            const wrCount = wr?.participantCount || 0
            const totalParticipants = (channel.total_participants || 0) + wrCount
            return (
              <tr
                key={channel.id}
                className={isSelected ? 'selected' : ''}
                onClick={() => onClick(channel)}
              >
                <td className="col-logo">
                  {channel.logo_url && getChannelLogo(channel.logo_url) ? (
                    <img
                      className="channel-logo"
                      src={getChannelLogo(channel.logo_url)}
                      alt=""
                    />
                  ) : (
                    <span className="channel-logo-placeholder" />
                  )}
                </td>
                <td className="col-name">{channel.name}</td>
                <td className="col-code">{channel.code}</td>
                <td className="col-source">{(channel.source_type || 'hls').toUpperCase()}</td>
                <td className="col-status">
                  <span className={`status-badge ${status}`}>
                    {STATUS_ICON[status]} {STATUS_LABEL[status]}
                  </span>
                </td>
                <td className="col-participants">{totalParticipants}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default ChannelTable
