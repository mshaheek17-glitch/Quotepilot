import React, { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import {
  BellRing,
  BookOpen,
  Inbox,
  LayoutDashboard,
  Menu,
  Repeat,
  Settings,
  Terminal,
  Timer,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { ToastContainer } from '../components/ui/Toast';

export const DashboardLayout: React.FC = () => {
  const { enquiries, settings } = useAppState();
  const [mobileOpen, setMobileOpen] = useState(false);

  const pendingCount = enquiries.filter(
    (e) => e.status === 'Awaiting approval' || e.status === 'New' || e.status === 'Needs details'
  ).length;

  const navItems = [
    { to: '/app', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/app/inbox', label: 'Inbox', icon: Inbox, badge: pendingCount },
    { to: '/app/catalogue', label: 'Catalogue & Rates', icon: BookOpen },
    { to: '/app/standing-orders', label: 'Standing Orders', icon: Repeat },
    { to: '/app/reminders', label: 'Reminders & Tasks', icon: BellRing },
    { to: '/app/demo', label: 'Demo Timer', icon: Timer },
    { to: '/app/settings', label: 'Settings', icon: Settings },
  ];

  const modeLabel =
    settings.mode === 'print'
      ? 'Print shop'
      : settings.mode === 'kirana'
      ? 'Kirana store'
      : 'Wholesaler';

  const SidebarContent = () => (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <Link
          to="/"
          onClick={() => setMobileOpen(false)}
          className="mb-6 flex items-center gap-2.5 px-2 py-1 text-white"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#172540] bg-[#0d172b]">
            <Terminal className="h-4 w-4 text-[#85a6e9]" />
          </span>
          <div>
            <span className="block font-display text-[18px] font-medium leading-none tracking-[-0.02em]">
              QuotePilot
            </span>
            <span className="mt-0.5 block text-[11px] text-[#abaebb]">{modeLabel}</span>
          </div>
        </Link>

        <nav className="space-y-1" aria-label="Dashboard navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-[8px] px-3 py-2 text-[14px] font-medium transition-colors duration-150 ${
                    isActive
                      ? 'bg-[#12244f] text-white border border-[#1e2b48]'
                      : 'text-[#abaebb] hover:bg-[#0d172b] hover:text-white border border-transparent'
                  }`
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="rounded-full bg-[#2862d7] px-2 py-0.5 text-[11px] font-mono-code text-white">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="rounded-[12px] border border-[#172540] bg-[#0e111b] p-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-[#6ce0a8]" />
          <span className="text-[12px] font-medium text-white">{settings.telegramHandle}</span>
        </div>
        <p className="mt-1 text-[11px] text-[#abaebb] truncate">{settings.shopName}</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0b0c0e] text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[#151e32] bg-[#0b0c0e] lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-[#151e32] bg-[#0b0c0e]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-full p-1.5 text-[#abaebb] hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#151e32] bg-[#0b0c0e]/90 px-4 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-[8px] border border-[#172540] bg-[#0d172b] p-2 text-white cursor-pointer"
          >
            <Menu className="h-4 w-4" />
          </button>
          <Link to="/" className="font-display text-[17px] font-medium text-white">
            QuotePilot
          </Link>
          <span className="text-[12px] text-[#85a6e9] font-mono-code">
            {pendingCount} pending
          </span>
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
          <Outlet />
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};
