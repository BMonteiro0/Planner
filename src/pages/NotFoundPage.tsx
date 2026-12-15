import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <header className="page-header" data-enter>
      <div className="titles">
        <p className="muted small">Erro 404</p>
        <h1 className="page-title">Página não encontrada</h1>
        <p className="muted">Esse endereço não existe no Planner.</p>
      </div>
      <div className="actions">
        <Link to="/" className="btn primary">
          Voltar ao início
        </Link>
      </div>
    </header>
  )
}
