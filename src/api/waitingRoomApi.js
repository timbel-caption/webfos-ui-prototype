import { authFetch } from '../services/adminApi'

export async function getRoomStatus(channelId) {
  const res = await authFetch(`/api/rooms/${channelId}/status`)
  return res.json()
}

export async function getAllRoomStatuses() {
  const res = await authFetch('/api/rooms/status')
  return res.json()
}

export async function getChannelDetail(channelId) {
  const res = await authFetch(`/api/rooms/${channelId}/channel`)
  return res.json()
}
