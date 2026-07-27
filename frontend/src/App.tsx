import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import DashboardPage from './pages/DashboardPage'
import PhasesPage from './pages/PhasesPage'
import TemplatePage from './pages/TemplatePage'
import CardAlbum from './pages/CardAlbum'
import SettingsPage from './pages/SettingsPage'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/phases" element={<PhasesPage />} />
          <Route path="/template" element={<TemplatePage />} />
          <Route path="/cards" element={<CardAlbum />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
