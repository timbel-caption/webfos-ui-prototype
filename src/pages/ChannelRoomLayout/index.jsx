import { Outlet, useParams } from 'react-router-dom'
import { WaitingRoomProvider } from '../../contexts/userView/WaitingRoomContext'

export default function ChannelRoomLayout() {
  const { channelId } = useParams()
  return (
    <WaitingRoomProvider channelId={channelId}>
      <Outlet />
    </WaitingRoomProvider>
  )
}
