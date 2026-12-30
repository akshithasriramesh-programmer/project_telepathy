import type { User } from 'firebase/auth';
import { LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';

export type NavTab = 'schedule' | 'classrooms' | 'bookings' | 'admin';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  authLoading: boolean;
}

export function Header({
  activeTab,
  onSelectTab,
  user,
  isAdmin,
  onSignIn,
  onSignOut,
  authLoading,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: NavTab; label: string }[] = [
    { id: 'schedule', label: 'Schedule' },
    { id: 'classrooms', label: 'Classrooms' },
    { id: 'bookings', label: 'My Bookings' },
    ...(isAdmin ? [{ id: 'admin' as NavTab, label: 'Manage Rooms' }] : []),
  ];

  const handleNav = (id: NavTab) => {
    onSelectTab(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#E6E1F2]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleNav('schedule')}
          className="text-xl font-bold tracking-tight text-[#161129] hover:text-violet-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 rounded"
        >
          ClassSlots
        </button>

        <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 rounded ${
                  active ? 'text-violet-800' : 'text-[#5D5478] hover:text-[#161129]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-0 -bottom-[17px] h-[2px] rounded-full transition-opacity duration-200 ${
                    active ? 'bg-violet-700 opacity-100' : 'bg-violet-300 opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`Sign out (${user.displayName || user.email || 'Account'})`}
              className="hidden sm:inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#161129] bg-white border border-[#D8D0EC] rounded-lg hover:bg-[#F3F0FF] hover:border-violet-300 hover:text-violet-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700"
            >
              <LogOut className="w-4 h-4 text-violet-700" />
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="inline-flex items-center justify-center px-5 py-2 text-sm font-medium text-white bg-violet-800 rounded-lg hover:bg-violet-900 shadow-xs disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 focus-visible:ring-offset-2"
            >
              {authLoading ? 'Signing in...' : 'Sign in'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 text-[#161129] rounded-lg hover:bg-[#F3F0FF] transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden bg-white border-t border-[#E6E1F2] px-4 py-3 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`block w-full text-left px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  active ? 'bg-[#F3F0FF] text-violet-800' : 'text-[#5D5478] hover:bg-[#F8F7FC] hover:text-[#161129]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {user && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onSignOut();
              }}
              className="flex items-center gap-2 w-full text-left px-3 py-2.5 text-sm font-medium text-[#161129] hover:bg-[#F3F0FF] rounded-lg cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-violet-700" />
              Sign out ({user.displayName || user.email})
            </button>
          )}
        </div>
      )}
    </header>
  );
}
