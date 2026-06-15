import './styles.css'

function RoomTable({ rooms, selectedChannelId, onClick }) {
  if (!rooms || rooms.length === 0) {
    return (
      <div className="empty-state">
        등록된 채널이 없습니다.
      </div>
    )
  }

  return (
    <div className="room-table-wrapper">
      <table className="room-table">
        <thead>
          <tr>
            <th>채널명</th>
            <th className="col-center">참가자 수</th>
          </tr>
        </thead>
        <tbody>
          {rooms.map((room) => {
            const isSelected = selectedChannelId === room.channelId
            return (
              <tr
                key={room.channelId}
                className={`clickable ${isSelected ? 'selected' : ''}`}
                onClick={() => onClick(room.channelId)}
              >
                <td>{room.channelName}</td>
                <td className="col-center">{room.participantCount ?? 0}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default RoomTable
