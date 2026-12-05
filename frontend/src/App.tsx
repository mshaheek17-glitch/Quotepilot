import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStateProvider } from './context/AppStateContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { LandingPage } from './pages/LandingPage';
import { DashboardHome } from './pages/DashboardHome';
import { InboxPage } from './pages/InboxPage';
import { EnquiryDetailPage } from './pages/EnquiryDetailPage';
import { CataloguePage } from './pages/CataloguePage';
import { StandingOrdersPage } from './pages/StandingOrdersPage';
import { RemindersPage } from './pages/RemindersPage';
import { DemoTimerPage } from './pages/DemoTimerPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <AppStateProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/app" element={<DashboardLayout />}>
            <Route index element={<DashboardHome />} />
            <Route path="inbox" element={<InboxPage />} />
            <Route path="enquiry/:id" element={<EnquiryDetailPage />} />
            <Route path="catalogue" element={<CataloguePage />} />
            <Route path="standing-orders" element={<StandingOrdersPage />} />
            <Route path="reminders" element={<RemindersPage />} />
            <Route path="demo" element={<DemoTimerPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppStateProvider>
  );
}

export default App;
