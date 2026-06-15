import './styles.css'

function Toast({ message, type = 'info', onClose }) {
  return (
    <div className={`toast toast--${type}`}>
      <span className="toast__message">{message}</span>
      <button className="toast__close" onClick={onClose}>&times;</button>
    </div>
  )
}

export default Toast
