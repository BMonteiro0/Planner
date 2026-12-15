import { Route, Routes } from 'react-router-dom'
import { Sidebar } from './components/Sidebar'
import { CalendarProviderRoot } from './features/calendar/CalendarContext'
import { CalendarPage } from './pages/CalendarPage'
import { ClassesPage } from './pages/ClassesPage'
import { CoursesPage } from './pages/CoursesPage'
import { HomePage } from './pages/HomePage'
import { ModulesPage } from './pages/ModulesPage'
import { NotFoundPage } from './pages/NotFoundPage'

export default function App() {
  return (
    <CalendarProviderRoot>
      <div className="shell">
        <Sidebar />
        <main className="main">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/calendario" element={<CalendarPage />} />
            <Route path="/aulas" element={<ClassesPage />} />
            <Route path="/cursos" element={<CoursesPage />} />
            <Route path="/modulos" element={<ModulesPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>
      </div>
    </CalendarProviderRoot>
  )
}
