import { useEffect, useMemo, useState, useCallback } from 'react'
import DataTable from '../../components/DataTable'
import SttEndpointFormModal from '../../components/SttEndpointFormModal'
import {
  fetchSttEndpoints,
  createSttEndpoint,
  updateSttEndpoint,
  deleteSttEndpoint,
} from '../../services/adminApi'
import './styles.css'

function truncate(s, max = 60) {
  if (!s) return ''
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

function SttEndpointsPage() {
  const [endpoints, setEndpoints] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modal, setModal] = useState({ open: false, item: null })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetchSttEndpoints()
      setEndpoints(Array.isArray(res?.endpoints) ? res.endpoints : [])
    } catch (e) {
      setError(e?.message || '목록 조회 실패')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const handleDelete = useCallback(async (id, name) => {
    if (!confirm(`'${name}' 엔드포인트를 삭제하시겠습니까?`)) return
    try {
      await deleteSttEndpoint(id)
      await load()
    } catch (e) {
      alert(e?.message || '삭제 실패')
    }
  }, [load])

  const columns = useMemo(() => [
    { accessorKey: 'provider', header: '프로바이더' },
    { accessorKey: 'name', header: '이름' },
    {
      accessorKey: 'endpoint',
      header: '엔드포인트',
      cell: ({ getValue }) => (
        <span title={getValue()}>{truncate(getValue(), 50)}</span>
      ),
    },
    {
      accessorKey: 'models',
      header: '모델',
      cell: ({ getValue }) => {
        const m = getValue() || []
        return <span title={m.join(', ')}>{truncate(m.join(', '), 30) || '-'}</span>
      },
      enableSorting: false,
    },
    {
      accessorKey: 'tag',
      header: '태그',
      cell: ({ getValue }) => getValue() || '-',
    },
    {
      accessorKey: 'timeout_sec',
      header: '타임아웃(s)',
      cell: ({ getValue }) => (getValue() != null ? getValue() : '-'),
    },
    {
      accessorKey: 'memo',
      header: '메모',
      cell: ({ getValue }) => (
        <span title={getValue() || ''}>{truncate(getValue(), 30) || '-'}</span>
      ),
      enableSorting: false,
    },
    {
      id: 'actions',
      header: '작업',
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const e = row.original
        return (
          <>
            <button className="btn btn-sm" onClick={() => setModal({ open: true, item: e })}>수정</button>
            <button className="btn btn-sm btn-danger" onClick={() => handleDelete(e.id, e.name)}>삭제</button>
          </>
        )
      },
    },
  ], [handleDelete])

  return (
    <div className="stt-endpoints-page">
      <div className="stt-endpoints-header">
        <div className="stt-endpoints-title">
          <span className="stt-endpoints-breadcrumb">설정</span>
          <h1>STT Endpoints</h1>
        </div>
        <button className="btn btn-primary" onClick={() => setModal({ open: true, item: null })}>
          추가
        </button>
      </div>

      {error && <div className="form-error">{error}</div>}

      <DataTable
        columns={columns}
        data={endpoints}
        emptyMessage={loading ? '불러오는 중...' : '등록된 STT Endpoint 가 없습니다.'}
        tableClassName="stt-endpoints-table"
      />

      <SttEndpointFormModal
        isOpen={modal.open}
        onClose={() => setModal({ open: false, item: null })}
        onSubmit={async (data) => {
          if (modal.item) {
            await updateSttEndpoint(modal.item.id, data)
          } else {
            await createSttEndpoint(data)
          }
          await load()
        }}
        endpoint={modal.item}
      />
    </div>
  )
}

export default SttEndpointsPage
