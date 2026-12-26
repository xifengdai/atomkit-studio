import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { DiscoverPage } from './pages/DiscoverPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { TemplatePreviewPage } from './pages/TemplatePreviewPage';
import { AutomationsPage } from './pages/AutomationsPage';
import { SettingsPage } from './pages/SettingsPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { StudioPage } from './pages/StudioPage';
import { PreviewPage } from './pages/PreviewPage';
import { PublicSitePage } from './pages/PublicSitePage';

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/my-projects" element={<ProjectsPage />} />
        <Route path="/discover" element={<DiscoverPage />} />
        <Route path="/templates" element={<TemplatesPage />} />
        <Route path="/templates/:templateId" element={<TemplatePreviewPage />} />
        <Route path="/automations" element={<AutomationsPage />} />
        <Route path="/settings/account" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="/projects/:projectId" element={<StudioPage />} />
      <Route path="/chat/:projectId" element={<StudioPage />} />
      <Route path="/preview/:projectId" element={<PreviewPage />} />
      <Route path="/p/:slug" element={<PublicSitePage />} />
    </Routes>
  );
}
