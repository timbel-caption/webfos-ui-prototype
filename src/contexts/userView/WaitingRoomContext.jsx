import { createContext, useContext } from 'react'
import { useWaitingRoom } from '../../hooks/userView/useWaitingRoom'

const WaitingRoomContext = createContext(null)

export function WaitingRoomProvider({ channelId, children }) {
  const value = useWaitingRoom(channelId)
  return (
    <WaitingRoomContext.Provider value={value}>
      {children}
    </WaitingRoomContext.Provider>
  )
}

export function useWaitingRoomCtx() {
  const ctx = useContext(WaitingRoomContext)
  if (!ctx) throw new Error('useWaitingRoomCtx must be used within WaitingRoomProvider')
  return ctx
}
