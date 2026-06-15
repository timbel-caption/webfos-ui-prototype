import { useState, useEffect, useMemo, useCallback } from 'react'
import { useChannels } from '../../hooks/useChannels'
import { getChannelLogo } from '../../assets/channelLogos'
import ChannelFormModal from '../../components/ChannelFormModal'
import ChannelDetailPanel from '../../components/ChannelDetailPanel'
import ConfirmModal from '../../components/ConfirmModal'
import DataTable from '../../components/DataTable'
import './styles.css'

function ChannelManagementPage() {
  const { channels, total, page, pageSize, loading, error, loadChannels, createChannel, updateChannel, deleteChannel } = useChannels()
  const [formOpen, setFormOpen] = useState(false)
  const [editChannel, setEditChannel] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [selectedChannel, setSelectedChannel] = useState(null)

  useEffect(() => {
    loadChannels(1)
  }, [loadChannels])

  const handleCreate = () => {
    setEditChannel(null)
    setFormOpen(true)
  }

  const handleEdit = (b) => {
    setEditChannel(b)
    setFormOpen(true)
  }

  const handleFormSubmit = async (data) => {
    if (editChannel) {
      await updateChannel(editChannel.id, data)
    } else {
      await createChannel(data)
    }
  }

  const handleDeleteClick = (b) => {
    setDeleteTarget(b)
    setConfirmOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (deleteTarget) {
      try {
        await deleteChannel(deleteTarget.id)
      } catch { /* useChannels handles errors */ }
    }
    setConfirmOpen(false)
    setDeleteTarget(null)
  }

  const handleToggleActive = useCallback(async (b) => {
    try {
      await updateChannel(b.id, { is_active: !b.is_active })
    } catch { /* useChannels handles errors */ }
  }, [updateChannel])

  const columns = useMemo(() => [
    {
      id: 'logo',
      header: '로고',
      meta: { className: 'cell-logo' },
      enableSorting: false,
      cell: ({ row }) => {
        const logoSrc = getChannelLogo(row.original.logo_url)
        return logoSrc ? <img src={logoSrc} alt="" style={{ height: 24, objectFit: 'contain' }} /> : '-'
      },
    },
    {
      accessorKey: 'code',
      header: '코드',
      meta: { className: 'cell-code' },
    },
    {
      accessorKey: 'name',
      header: '채널명',
    },
    {
      accessorKey: 'source_type',
      header: '소스 유형',
      cell: ({ getValue }) => {
        const type = getValue() || 'hls'
        return (
          <span className={`source-type-badge source-type-${type}`}>
            {type.toUpperCase()}
          </span>
        )
      },
    },
    {
      accessorKey: 'signaling_ws_url_main',
      header: 'Signaling WS URL',
      meta: { className: 'cell-url' },
      cell: ({ row }) => {
        const b = row.original
        return b.signaling_ws_url_main || (b.source_type === 'whip' ? '(자동 생성)' : '-')
      },
    },
    {
      id: 'status',
      header: '상태',
      accessorKey: 'is_active',
      cell: ({ row }) => {
        const b = row.original
        return (
          <span
            className={`status-badge ${b.is_active ? 'active' : 'inactive'}`}
            onClick={(e) => { e.stopPropagation(); handleToggleActive(b) }}
            title="클릭하여 상태 변경"
          >
            {b.is_active ? '활성' : '비활성'}
          </span>
        )
      },
      enableSorting: false,
    },
    {
      id: 'actions',
      header: '작업',
      meta: { className: 'cell-actions' },
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const b = row.original
        return (
          <>
            <button className="btn-icon" title="수정" onClick={(e) => { e.stopPropagation(); handleEdit(b) }}>수정</button>
            <button className="btn-icon btn-icon-danger" title="삭제" onClick={(e) => { e.stopPropagation(); handleDeleteClick(b) }}>삭제</button>
          </>
        )
      },
    },
  ], [handleToggleActive])

  return (
    <div className="channel-mgmt">
      <header className="channel-mgmt-header">
        <h1>채널 관리</h1>
        <button className="btn btn-primary" onClick={handleCreate}>채널 추가</button>
      </header>

      {error && <div className="error-banner">{error}</div>}

      <div className="channel-mgmt-body">
        <div className="channel-table-wrapper">
          <DataTable
            columns={columns}
            data={channels}
            page={page}
            pageSize={pageSize}
            total={total}
            loading={loading}
            emptyMessage="등록된 채널이 없습니다."
            onPageChange={(p) => loadChannels(p)}
            onRowClick={(b) => setSelectedChannel(b)}
            selectedRowId={selectedChannel?.id}
            tableClassName="channel-table"
          />
        </div>

        {selectedChannel && (
          <ChannelDetailPanel
            channel={selectedChannel}
            onClose={() => setSelectedChannel(null)}
            onEdit={(ch) => handleEdit(ch)}
            onDelete={(ch) => handleDeleteClick(ch)}
          />
        )}
      </div>

      <ChannelFormModal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleFormSubmit}
        channel={editChannel}
      />

      <ConfirmModal
        isOpen={confirmOpen}
        title="채널 삭제"
        message={deleteTarget ? `"${deleteTarget.name}" 채널을 삭제하시겠습니까?` : ''}
        onConfirm={handleDeleteConfirm}
        onCancel={() => { setConfirmOpen(false); setDeleteTarget(null) }}
      />
    </div>
  )
}

export default ChannelManagementPage
