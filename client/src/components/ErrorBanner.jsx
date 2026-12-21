export default function ErrorBanner({ message, onClose }) {
  if (!message) return null
  return (
    <div className="error" role="alert">
      <span>{message}</span>
      {onClose && <button className="link" onClick={onClose} aria-label="Dismiss">×</button>}
    </div>
  )
}
