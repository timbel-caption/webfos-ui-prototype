import { useState, useEffect, useCallback } from 'react'
import ChannelTable from '../../components/ChannelTable'
import RoomTable from '../../components/RoomTable'
import DashboardChannelPanel from '../../components/DashboardChannelPanel'
import ServiceStatusBar from '../../components/ServiceStatusBar'
import ServiceDetailPanel from '../../components/ServiceDetailPanel'
import { useAdminApi } from '../../hooks/useAdminApi'
import { useMonitoring } from '../../hooks/useMonitoring'
import './styles.css'

function DashboardPage() {
  const {
    channels, rooms, loading, error,
    fetchChannels, fetchRooms, fetchRoomDetail, roomDetail,
    waitingRoomStatuses, waitingRoomDetail,
    fetchWaitingRoomData, fetchWaitingRoomDetailById,
  } = useAdminApi()
  const { services, incidents, overallStatus, selectedService, setSelectedService } = useMonitoring()
  const [selectedChannel, setSelectedChannel] = useState(null)
  const [showIncidents, setShowIncidents] = useState(false)

  useEffect(() => {
    fetchChannels()
    fetchWaitingRoomData()
    const interval = setInterval(() => {
      fetchChannels()
      fetchWaitingRoomData()
    }, 5000)
    return () => clearInterval(interval)
  }, [fetchChannels, fetchWaitingRoomData])

  const handleSelectChannel = useCallback((channel) => {
    setSelectedChannel(channel)
    setSelectedService(null)
    setShowIncidents(false)
    // Auto-fetch main variant room detail
    const mainStatus = channel.live_status?.find(s => s.variant === 'main')
    if (mainStatus?.room_name && mainStatus.is_room_active) {
      fetchRoomDetail(mainStatus.room_name)
    }
    // Also fetch waiting room detail for this channel
    fetchWaitingRoomDetailById(channel.id)
  }, [fetchRoomDetail, fetchWaitingRoomDetailById, setSelectedService])

  const handleSelectVariant = useCallback((roomName) => {
    if (roomName) {
      fetchRoomDetail(roomName)
    }
  }, [fetchRoomDetail])

  const handleCloseChannelPanel = useCallback(() => {
    setSelectedChannel(null)
  }, [])

  const handleSelectWaitingRoom = useCallback((channelId) => {
    // Find matching channel from channels list
    const channel = channels.find(ch => ch.id === channelId)
    if (channel) {
      setSelectedChannel(channel)
      setSelectedService(null)
      setShowIncidents(false)
      // Fetch room detail if active
      const mainStatus = channel.live_status?.find(s => s.variant === 'main')
      if (mainStatus?.room_name && mainStatus.is_room_active) {
        fetchRoomDetail(mainStatus.room_name)
      }
    }
    fetchWaitingRoomDetailById(channelId)
  }, [channels, fetchRoomDetail, fetchWaitingRoomDetailById, setSelectedService])

  const handleSelectService = useCallback((name) => {
    setSelectedService(name)
    setSelectedChannel(null)
    setShowIncidents(false)
  }, [setSelectedService])

  const handleShowIncidents = useCallback(() => {
    setShowIncidents(true)
    setSelectedService(null)
    setSelectedChannel(null)
  }, [setSelectedService])

  const handleCloseServicePanel = useCallback(() => {
    setSelectedService(null)
    setShowIncidents(false)
  }, [setSelectedService])

  const waitingRoomParticipantCount = waitingRoomStatuses.reduce(
    (sum, r) => sum + (r.participantCount || 0), 0
  )
  const totalParticipants = channels.reduce((sum, ch) => sum + (ch.total_participants || 0), 0)
    + waitingRoomParticipantCount
  const activeServiceData = services.find((s) => s.name === selectedService) || null

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>Webfos 관리자 대시보드</h1>
        <div className="dashboard-stats">
          <div className="stat">
            <span className="stat-value">{channels.length}</span>
            <span className="stat-label">채널</span>
          </div>
          <div className="stat">
            <span className="stat-value">{totalParticipants}</span>
            <span className="stat-label">참가자</span>
          </div>
        </div>
      </header>

      <ServiceStatusBar
        services={services}
        incidents={incidents}
        onSelectService={handleSelectService}
        onShowIncidents={handleShowIncidents}
      />

      {error && (
        <div className="error-banner">
          {error}
        </div>
      )}

      <main className="dashboard-content">
        <section className="tables-section">
          <div className="table-block">
            <h2>채널 목록 {loading && <span className="loading-indicator">갱신중...</span>}</h2>
            <ChannelTable
              channels={channels}
              waitingRoomStatuses={waitingRoomStatuses}
              selectedChannelId={selectedChannel?.id}
              onClick={handleSelectChannel}
            />
          </div>

          <div className="table-block">
            <h2>대기실 현황 <span className="count-badge">{channels.length}</span></h2>
            <RoomTable
              rooms={channels.map(ch => {
                const wr = waitingRoomStatuses.find(r => r.channelId === ch.id)
                return { channelId: ch.id, channelName: ch.name, participantCount: wr?.participantCount || 0 }
              })}
              selectedChannelId={selectedChannel?.id}
              onClick={handleSelectWaitingRoom}
            />
          </div>
        </section>

        {selectedChannel && (
          <DashboardChannelPanel
            channel={selectedChannel}
            roomDetail={roomDetail}
            waitingRoomDetail={waitingRoomDetail}
            onSelectVariant={handleSelectVariant}
            onClose={handleCloseChannelPanel}
          />
        )}

        {(selectedService || showIncidents) && (
          <ServiceDetailPanel
            service={activeServiceData}
            incidents={incidents}
            onClose={handleCloseServicePanel}
            showIncidentsOnly={showIncidents}
          />
        )}
      </main>
    </div>
  )
}

export default DashboardPage
