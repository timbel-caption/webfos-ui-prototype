import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
} from '@tanstack/react-table'
import './styles.css'

const coreRowModel = getCoreRowModel()
const sortedRowModel = getSortedRowModel()
const clickableRowStyle = { cursor: 'pointer' }

function DataTable({
  columns,
  data,
  pageCount,
  page,
  pageSize,
  total,
  onPageChange,
  loading = false,
  emptyMessage = '데이터가 없습니다.',
  tableClassName = '',
  wrapperClassName = '',
  onRowClick,
  selectedRowId,
  getRowClassName,
  infiniteScroll = false,
  hasMore = false,
  onLoadMore,
}) {
  const [sorting, setSorting] = useState([])
  const [columnVisibility, setColumnVisibility] = useState({})
  const [columnMenuOpen, setColumnMenuOpen] = useState(false)
  const sentinelRef = useRef(null)
  const wrapperRef = useRef(null)

  const stableOnLoadMore = useCallback(() => {
    if (onLoadMore) onLoadMore()
  }, [onLoadMore])

  useEffect(() => {
    if (!infiniteScroll || !sentinelRef.current || !wrapperRef.current) return
    const sentinel = sentinelRef.current
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          stableOnLoadMore()
        }
      },
      { threshold: 0.1, root: wrapperRef.current },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [infiniteScroll, hasMore, loading, stableOnLoadMore])

  const computedPageCount = pageCount ?? Math.max(1, Math.ceil((total ?? 0) / (pageSize ?? 20)))

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnVisibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: coreRowModel,
    getSortedRowModel: sortedRowModel,
    manualPagination: true,
    pageCount: computedPageCount,
  })

  const hasToggleableColumns = useMemo(
    () => columns.some((c) => c.enableHiding !== false && c.id !== 'actions'),
    [columns],
  )

  const visibleColumns = table.getVisibleLeafColumns()

  const { pinnedOffsets, lastPinnedId, hasPinned } = useMemo(() => {
    const offsets = {}
    let lastId = null
    let cumLeft = 0
    for (const col of visibleColumns) {
      if (col.columnDef.meta?.pinned === 'left') {
        offsets[col.id] = cumLeft
        lastId = col.id
        cumLeft += (col.columnDef.size || 150)
      }
    }
    return { pinnedOffsets: offsets, lastPinnedId: lastId, hasPinned: lastId !== null }
  }, [visibleColumns])

  const cellStyles = useMemo(() => {
    const map = {}
    for (const col of visibleColumns) {
      const def = col.columnDef
      const style = {}
      if (def.size) { style.width = def.size; style.minWidth = def.size }
      if (pinnedOffsets[col.id] != null) { style.position = 'sticky'; style.left = pinnedOffsets[col.id] }
      if (Object.keys(style).length > 0) map[col.id] = style
    }
    return map
  }, [visibleColumns, pinnedOffsets])

  const thStyles = useMemo(() => {
    const map = {}
    for (const colId of Object.keys(cellStyles)) {
      if (pinnedOffsets[colId] != null) {
        map[colId] = { ...cellStyles[colId], zIndex: 3 }
      } else {
        map[colId] = cellStyles[colId]
      }
    }
    return map
  }, [cellStyles, pinnedOffsets])

  const tdStyles = useMemo(() => {
    const map = {}
    for (const colId of Object.keys(cellStyles)) {
      if (pinnedOffsets[colId] != null) {
        map[colId] = { ...cellStyles[colId], zIndex: 2 }
      } else {
        map[colId] = cellStyles[colId]
      }
    }
    return map
  }, [cellStyles, pinnedOffsets])

  const cellClassNames = useMemo(() => {
    const map = {}
    for (const col of visibleColumns) {
      const parts = []
      if (pinnedOffsets[col.id] != null) parts.push('pinned')
      if (col.id === lastPinnedId) parts.push('is-last-pinned')
      if (parts.length > 0) map[col.id] = parts.join(' ')
    }
    return map
  }, [visibleColumns, pinnedOffsets, lastPinnedId])

  return (
    <div className="data-table-container">
      {hasToggleableColumns && (
        <div className="data-table-toolbar">
          <div className="column-toggle-wrapper">
            <button
              className="btn btn-secondary btn-sm column-toggle-btn"
              onClick={() => setColumnMenuOpen(!columnMenuOpen)}
            >
              컬럼 ▾
            </button>
            {columnMenuOpen && (
              <div className="column-toggle-menu">
                {table.getAllLeafColumns()
                  .filter((col) => col.id !== 'actions')
                  .map((col) => (
                    <label key={col.id} className="column-toggle-item">
                      <input
                        type="checkbox"
                        checked={col.getIsVisible()}
                        onChange={col.getToggleVisibilityHandler()}
                      />
                      <span>{typeof col.columnDef.header === 'string' ? col.columnDef.header : col.id}</span>
                    </label>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div ref={wrapperRef} className={`data-table-wrapper ${hasPinned ? 'has-pinned' : ''} ${wrapperClassName}`}>
        <table className={`data-table ${tableClassName}`}>
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const colId = header.column.id
                  const baseClass = cellClassNames[colId] || ''
                  const sortableClass = header.column.getCanSort() ? 'sortable' : ''
                  const thClass = baseClass && sortableClass ? `${sortableClass} ${baseClass}` : (sortableClass || baseClass)
                  return (
                    <th
                      key={header.id}
                      style={thStyles[colId]}
                      className={thClass}
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      <span className="th-content">
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getIsSorted() === 'asc' && ' ▲'}
                        {header.column.getIsSorted() === 'desc' && ' ▼'}
                        {header.column.getCanSort() && !header.column.getIsSorted() && (
                          <span className="sort-hint"> ⇅</span>
                        )}
                      </span>
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading && data.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length} className="table-empty">
                  불러오는 중...
                </td>
              </tr>
            ) : table.getRowModel().rows.length === 0 ? (
              <tr>
                <td colSpan={visibleColumns.length} className="table-empty">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  row={row}
                  selectedRowId={selectedRowId}
                  getRowClassName={getRowClassName}
                  onRowClick={onRowClick}
                  tdStyles={tdStyles}
                  cellClassNames={cellClassNames}
                />
              ))
            )}
          </tbody>
        </table>
        {infiniteScroll && (
          <div ref={sentinelRef} className="data-table-sentinel">
            {loading && data.length > 0 && '불러오는 중...'}
            {!hasMore && data.length > 0 && '모든 데이터를 불러왔습니다'}
          </div>
        )}
      </div>

      {!infiniteScroll && computedPageCount > 1 && onPageChange ? (
        <div className="pagination">
          <button
            className="btn btn-secondary"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
          >
            이전
          </button>
          <span className="page-info">{page} / {computedPageCount}</span>
          <button
            className="btn btn-secondary"
            disabled={page >= computedPageCount}
            onClick={() => onPageChange(page + 1)}
          >
            다음
          </button>
        </div>
      ) : null}
    </div>
  )
}

const TableRow = React.memo(function TableRow({ row, selectedRowId, getRowClassName, onRowClick, tdStyles, cellClassNames }) {
  const isSelected = selectedRowId != null && row.original.id === selectedRowId
  const extraClass = getRowClassName ? getRowClassName(row.original) : ''
  const className = `${isSelected ? 'selected' : ''} ${extraClass}`.trim()
  return (
    <tr
      className={className || undefined}
      onClick={onRowClick ? () => onRowClick(row.original) : undefined}
      style={onRowClick ? clickableRowStyle : undefined}
    >
      {row.getVisibleCells().map((cell) => {
        const colId = cell.column.id
        const baseClass = cellClassNames[colId] || ''
        const metaClass = cell.column.columnDef.meta?.className || ''
        const tdClass = baseClass && metaClass ? `${metaClass} ${baseClass}` : (metaClass || baseClass)
        return (
          <td key={cell.id} style={tdStyles[colId]} className={tdClass || undefined}>
            {flexRender(cell.column.columnDef.cell, cell.getContext())}
          </td>
        )
      })}
    </tr>
  )
})

export default DataTable
