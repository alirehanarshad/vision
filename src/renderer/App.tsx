import React, { useEffect } from 'react';
import { useAppStore, type ActivePage } from './store/app-store';
import { useSessionStore } from './store/session-store';
import { BrandLogo } from './components/common/BrandLogo';
import { DashboardPage } from './pages/dashboard';
import { HistoryPage } from './pages/history';
import { SettingsPage } from './pages/settings';

export function App() {
  const activePage = useAppStore((s) => s.activePage);
  const setActivePage = useAppStore((s) => s.setActivePage);
  const bootstrap = useAppStore((s) => s.bootstrap);
  const snapshot = useSessionStore((s) => s.snapshot);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  const navItems: { id: ActivePage; label: string }[] = [
    { id: 'dashboard', label: 'Live' },
    { id: 'history', label: 'History' },
    { id: 'settings', label: 'Settings' },
  ];

  const isConnected =
    snapshot.state === 'connected' ||
    snapshot.state === 'listening' ||
    snapshot.state === 'processing' ||
    snapshot.state === 'speaking';

  return (
    <div className="h-screen w-screen flex flex-col bg-black text-white overflow-hidden">
      {/* Razor-sharp monochrome architectural header */}
      <header className="h-14 px-6 border-b border-white/[0.1] bg-black flex items-center justify-between gap-6 shrink-0">
        <div className="flex items-center gap-4">
          <BrandLogo height={20} />
        </div>

        <nav aria-label="Primary" className="flex items-center h-full">
          {navItems.map((item) => {
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`relative h-full px-5 text-[13px] font-medium tracking-[-0.01em] transition-colors ${
                  active ? 'text-white' : 'text-neutral-500 hover:text-neutral-200'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-white" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 text-[12px] font-mono text-neutral-400 min-w-[100px] justify-end">
          <span
            className={`w-1.5 h-1.5 ${
              isConnected
                ? 'bg-white'
                : snapshot.state === 'connecting' || snapshot.state === 'reconnecting'
                  ? 'bg-neutral-400 animate-pulse'
                  : 'bg-neutral-700'
            }`}
          />
          <span className={isConnected ? 'text-white' : 'text-neutral-500'}>
            {isConnected
              ? 'ONLINE'
              : snapshot.state === 'connecting'
                ? 'SYNC'
                : snapshot.state === 'reconnecting'
                  ? 'RETRY'
                  : 'OFFLINE'}
          </span>
        </div>
      </header>

      <main className="flex-1 min-h-0 flex flex-col">
        {activePage === 'dashboard' && <DashboardPage />}
        {activePage === 'history' && <HistoryPage />}
        {activePage === 'settings' && <SettingsPage />}
      </main>
    </div>
  );
}
