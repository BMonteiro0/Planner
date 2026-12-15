import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { modules, upcomingModules } from '../modules/registry'

export function ModulesPage() {
  return (
    <>
      <header className="page-header" data-enter>
        <div className="titles">
          <h1 className="page-title">Módulos</h1>
          <p className="muted">O Planner é feito de módulos. Os ativos aparecem no menu lateral.</p>
        </div>
      </header>

      <section className="card" aria-labelledby="ativos-t">
        <h2 id="ativos-t" className="card-title">
          Ativos
        </h2>
        <div className="module-grid">
          {modules
            .filter((m) => m.id !== 'home')
            .map((module) => (
              module.kind === 'internal' ? (
                <Link key={module.id} to={module.path} className="module-tile linked">
                  <span className="icon-tile">
                    <Icon name={module.icon} size={20} />
                  </span>
                  <strong>{module.label}</strong>
                  <span className="tile-action">Abrir {module.label.toLowerCase()}</span>
                </Link>
              ) : module.url ? (
                <a key={module.id} href={module.url} target="_blank" rel="noreferrer" className="module-tile linked">
                  <span className="icon-tile">
                    <Icon name={module.icon} size={20} />
                  </span>
                  <strong>{module.label}</strong>
                  <span className="tile-action">
                    Abrir app financeiro <Icon name="external" size={14} />
                  </span>
                </a>
              ) : (
                <div key={module.id} className="module-tile">
                  <span className="icon-tile">
                    <Icon name={module.icon} size={20} />
                  </span>
                  <strong>{module.label}</strong>
                  <span>{module.hint}</span>
                </div>
              )
            ))}
        </div>
      </section>

      <section className="card" aria-labelledby="breve-t">
        <h2 id="breve-t" className="card-title">
          Próximos módulos
        </h2>
        <div className="module-grid">
          {upcomingModules.map((module) => (
            <div key={module.title} className="module-tile upcoming">
              <span className="badge">Em breve</span>
              <strong>{module.title}</strong>
              {module.description}
            </div>
          ))}
        </div>
        <p className="subtle xsmall">
          Para criar um módulo: adicione a página em <code className="mono">src/pages</code>, registre em{' '}
          <code className="mono">src/modules/registry.ts</code> e crie a rota em <code className="mono">src/App.tsx</code>.
        </p>
      </section>
    </>
  )
}
