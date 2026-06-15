import { useState, useEffect, useCallback, useMemo } from 'react'
import Modal from '../Modal'
import './styles.css'

const STORAGE_KEY = 'user-client-phrases'

function PhrasesModal({ open, onClose }) {
  const [phrases, setPhrases] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []
    } catch { return [] }
  })

  useEffect(() => {
    if (!open) return
    try {
      setPhrases(JSON.parse(localStorage.getItem(STORAGE_KEY)) || [])
    } catch { /* keep current state */ }
  }, [open])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(phrases))
  }, [phrases])

  const addPhrase = useCallback(() => {
    setPhrases(prev => [...prev, { id: crypto.randomUUID(), from: '', to: '' }])
  }, [])

  const updatePhrase = useCallback((id, field, value) => {
    setPhrases(prev => prev.map(p => p.id === id ? { ...p, [field]: value } : p))
  }, [])

  const removePhrase = useCallback((id) => {
    setPhrases(prev => prev.filter(p => p.id !== id))
  }, [])

  const handleExport = useCallback(() => {
    const content = phrases
      .filter(p => p.from.trim() && p.to.trim())
      .map(p => `${p.from}\t${p.to}`)
      .join('\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = '상용구.txt'
    a.click()
    URL.revokeObjectURL(url)
  }, [phrases])

  const handleImport = useCallback(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.txt'
    input.onchange = (e) => {
      const file = e.target.files[0]
      if (!file) return
      const reader = new FileReader()
      reader.onload = (ev) => {
        const lines = ev.target.result.split('\n')
        const imported = []
        for (const line of lines) {
          const tabIdx = line.indexOf('\t')
          if (tabIdx === -1) continue
          const a = line.slice(0, tabIdx)
          const b = line.slice(tabIdx + 1).replace(/\r$/, '')
          if (!a || a.includes(' ') || !b) continue
          imported.push({ id: crypto.randomUUID(), from: a, to: b })
        }
        if (imported.length === 0) return
        setPhrases(prev => {
          const existingFroms = new Set(prev.map(p => p.from))
          const unique = imported.filter(p => !existingFroms.has(p.from))
          const duplicates = imported.filter(p => existingFroms.has(p.from))
          if (duplicates.length > 0) {
            setImportConflict({ unique, duplicates })
            return prev
          }
          return [...prev, ...unique]
        })
      }
      reader.readAsText(file, 'UTF-8')
    }
    input.click()
  }, [])

  const [importConflict, setImportConflict] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')

  const filteredPhrases = useMemo(() => {
    if (!searchQuery.trim()) return phrases
    const q = searchQuery.trim().toLowerCase()
    return phrases.filter(p =>
      p.from.toLowerCase().includes(q) || p.to.toLowerCase().includes(q)
    )
  }, [phrases, searchQuery])

  return (
    <Modal open={open} title="상용구 관리" confirmText="닫기" variant="alert"
      onConfirm={onClose} onCancel={onClose} className="uv-modal-wide">
      <div className="uv-phrases-content">
        <div className="uv-phrases-toolbar">
          <button type="button" className="uv-phrases-add-btn" onClick={addPhrase}>
            + 항목 추가
          </button>
          <button type="button" className="uv-phrases-io-btn" onClick={handleImport}>
            가져오기
          </button>
          <button type="button" className="uv-phrases-io-btn" onClick={handleExport}>
            내보내기
          </button>
        </div>
        {phrases.length > 0 && (
          <>
            <div className="uv-phrases-search-wrap">
              <span className="uv-phrases-search-icon">🔍</span>
              <input className="uv-phrases-search" placeholder="검색..."
                value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
            </div>
            <div className="uv-phrases-header-row">
              <span className="uv-phrases-col-label">치환 전</span>
              <span className="uv-phrases-col-label">치환 후</span>
              <span className="uv-phrases-col-action" />
            </div>
          </>
        )}
        <div className="uv-phrases-list">
          {filteredPhrases.map(p => (
            <div key={p.id} className="uv-phrases-row">
              <input className="uv-phrases-input" placeholder="입력 단어"
                value={p.from} onChange={e => updatePhrase(p.id, 'from', e.target.value)} />
              <span className="uv-phrases-arrow">→</span>
              <input className="uv-phrases-input" placeholder="치환 결과"
                value={p.to} onChange={e => updatePhrase(p.id, 'to', e.target.value)} />
              <button type="button" className="uv-phrases-delete-btn"
                onClick={() => removePhrase(p.id)}>✕</button>
            </div>
          ))}
        </div>
      </div>
      <Modal
        open={!!importConflict}
        title="중복 상용구"
        confirmText="덮어쓰기"
        cancelText="건너뛰기"
        onConfirm={() => {
          setPhrases(prev => {
            const updated = [...prev]
            updated.push(...importConflict.unique)
            for (const dup of importConflict.duplicates) {
              const idx = updated.findIndex(p => p.from === dup.from)
              if (idx !== -1) updated[idx] = { ...updated[idx], to: dup.to }
            }
            return updated
          })
          setImportConflict(null)
        }}
        onCancel={() => {
          if (importConflict.unique.length > 0) {
            setPhrases(prev => [...prev, ...importConflict.unique])
          }
          setImportConflict(null)
        }}
      >
        <p>{importConflict?.duplicates.length}개의 중복 항목이 있습니다. 덮어쓰시겠습니까?</p>
      </Modal>
    </Modal>
  )
}

export default PhrasesModal
