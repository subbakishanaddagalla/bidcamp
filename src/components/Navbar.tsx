import React from 'react';
import { Gavel, Users, Grid3X3, HelpCircle, User, Palette } from 'lucide-react';
import { useTheme } from '../theme/ThemeProvider.tsx';

export type AppView = 'home' | 'rooms' | 'auction' | 'grid' | 'oddoneout';

interface NavbarProps {
  activeView: AppView;
  inActiveRoom: boolean;
  managerName?: string;
  onEditManagerName?: () => void;
  onNavigate: (view: AppView) => void;
  onOpenCreate: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  inActiveRoom,
  managerName,
  onEditManagerName,
  onNavigate,
  onOpenCreate,
}) => {
  const { openStudio } = useTheme();
  const navItems: { id: AppView; label: string }[] = [
    { id: inActiveRoom ? 'auction' : 'home', label: inActiveRoom ? 'Live Table' : 'Home' },
    { id: 'rooms', label: 'Rooms' },
    { id: 'grid', label: 'Cricket Grid' },
    { id: 'oddoneout', label: 'Odd One Out' },
  ];

  const initials = managerName?.trim()
    ? managerName
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('')
    : null;

  return (
    <header className="sticky top-0 z-40 h-14 sm:h-16 border-b border-line bg-canvas/94 backdrop-blur-md transition-colors duration-200">
      <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8">
        {/* Zone 1: Single clean wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="cursor-pointer group flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-ink transition-colors group-hover:bg-accent-hover">
            <Gavel className="h-4 w-4 stroke-[2.2]" />
          </span>
          <span className="font-display text-2xl font-bold tracking-wide text-ink">
            BidCamp
          </span>
        </button>

        {/* Zone 2: Clean typographic nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isActive
                    ? 'border-accent text-ink'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme studio button + Manager trigger + Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openStudio}
            title="Open Theme Studio"
            aria-label="Open Theme Studio"
            className="cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-accent-text active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Palette className="h-[18px] w-[18px]" />
          </button>

          {managerName && (
            <button
              type="button"
              onClick={onEditManagerName}
              title="Change manager name"
              className="cursor-pointer flex min-h-[38px] items-center gap-2 rounded-lg px-1.5 sm:px-2 py-1.5 text-left transition-colors hover:bg-subtle active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-subtle font-mono text-[11px] font-bold text-accent-text">
                {initials || <User className="h-3.5 w-3.5" />}
              </span>
              <span className="hidden sm:inline max-w-[120px] truncate text-xs font-semibold text-ink">
                {managerName}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCreate}
            className="cursor-pointer inline-flex min-h-[38px] items-center justify-center whitespace-nowrap shrink-0 rounded-lg bg-accent px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
          >
            Host Room
          </button>
        </div>
      </div>
    </header>
  );
};

interface MobileBottomNavProps {
  activeView: AppView;
  inActiveRoom: boolean;
  onNavigate: (view: AppView) => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeView,
  inActiveRoom,
  onNavigate,
}) => {
  const items: { id: AppView; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: inActiveRoom ? 'auction' : 'home', label: inActiveRoom ? 'Table' : 'Home', icon: Gavel },
    { id: 'rooms', label: 'Rooms', icon: Users },
    { id: 'grid', label: 'Grid', icon: Grid3X3 },
    { id: 'oddoneout', label: 'Quiz', icon: HelpCircle },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md pb-safe md:hidden transition-colors duration-200"
    >
      <div className="grid h-14 grid-cols-4 items-center px-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`cursor-pointer relative flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                isActive ? 'text-accent-text' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[11px] font-semibold leading-none">{item.label}</span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-accent"
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
