import MDEditor from '@uiw/react-md-editor'
import { useTheme } from '../../contexts/ThemeContext'
import './styles.css'

function MarkdownDocViewerModal({ isOpen, onClose, doc }) {
  const { theme } = useTheme()
  if (!isOpen || !doc) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card markdown-doc-viewer-modal"
        onClick={(e) => e.stopPropagation()}
        data-color-mode={theme}
      >
        <div className="markdown-doc-viewer-header">
          <h3 className="modal-title">{doc.title}</h3>
          <button type="button" className="markdown-doc-viewer-close" onClick={onClose}>&times;</button>
        </div>
        <div className="markdown-doc-viewer-body">
          <MDEditor.Markdown source={doc.content || ''} />
        </div>
        <div className="markdown-doc-viewer-footer">
          <span className="markdown-doc-viewer-meta">
            업데이트: {doc.updated_at ? new Date(doc.updated_at).toLocaleString('ko-KR') : '-'}
          </span>
          <button type="button" className="btn btn-secondary" onClick={onClose}>닫기</button>
        </div>
      </div>
    </div>
  )
}

export default MarkdownDocViewerModal
