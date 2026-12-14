import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="empty">
      <strong>Página não encontrada</strong>
      Esse endereço não existe no Planner.
      <Link to="/" className="btn">
        Voltar ao início
      </Link>
    </div>
  )
}
