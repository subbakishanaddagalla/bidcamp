import React, { useEffect, useRef } from 'react';
import { Gavel, Users, Grid3X3, HelpCircle, Trophy, User, LogOut } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton.tsx';

export type AppView = 'home' | 'rooms' | 'auction' | 'grid' | 'oddoneout' | 'leaderboard';

interface NavbarProps {
  activeView: AppView;
  inActiveRoom: boolean;
  activeRoomId?: string | null;
  onLeaveRoom?: () => void;
  managerName?: string;
  userPhotoURL?: string | null;
  isSignedIn?: boolean;
  onOpenProfile?: () => void;
  onEditManagerName?: () => void;
  onNavigate: (view: AppView) => void;
  onOpenCreate: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  inActiveRoom,
  activeRoomId,
  onLeaveRoom,
  managerName,
  userPhotoURL,
  isSignedIn,
  onOpenProfile,
  onEditManagerName,
  onNavigate,
  onOpenCreate,
}) => {
  const navItems: { id: AppView; label: string }[] = [
    { id: inActiveRoom ? 'auction' : 'home', label: inActiveRoom ? 'Live Table' : 'Home' },
    { id: 'rooms', label: 'Rooms' },
    { id: 'leaderboard', label: 'Rankings' },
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

  const progressRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updateProgress = () => {
      if (!progressRef.current) return;
      const scrollTop = window.scrollY;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollTop / maxScroll)) : 0;
      progressRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
    };
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, [activeView, inActiveRoom]);

  return (
    <header className="sticky top-0 z-40 h-14 sm:h-16 border-b border-line bg-canvas/90 backdrop-blur-xl transition-colors duration-200 overflow-x-clip">
      <div className="mx-auto flex h-full max-w-[1560px] items-center justify-between gap-1.5 sm:gap-8 px-2.5 sm:px-8">
        {/* Zone 1: Wordmark + creator signature */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="cursor-pointer group flex min-w-0 flex-1 md:flex-initial items-center gap-2 sm:gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-md"
        >
          <img
            src="/assets/aistudio/image_ecc051bb.png"
            alt="BidCamp logo"
            className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl object-cover ring-1 ring-white/20 shadow-md transition-transform duration-200 group-hover:scale-105"
          />
          <span className="flex min-w-0 flex-col leading-none text-left">
            <span className="font-display truncate text-lg sm:text-2xl font-bold tracking-wide text-ink">
              BidCamp
            </span>
            <span className="mt-0.5 truncate text-[10px] sm:text-[11px] font-medium text-muted">
              by Subba Kishan Addagalla
            </span>
          </span>
        </button>

        {/* Zone 2: Clean typographic nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-8 text-sm font-medium shrink-0"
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

        {/* Zone 3: Download + Manager trigger + Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
          <PWAInstallButton compact={inActiveRoom} />

          {(managerName || isSignedIn) && (
            <button
              type="button"
              onClick={onOpenProfile ?? onEditManagerName}
              title={isSignedIn ? 'Open career profile' : 'Sign in or change manager name'}
              className="cursor-pointer flex h-9 w-9 sm:h-auto sm:w-auto sm:min-h-[40px] items-center justify-center gap-2 rounded-lg p-0 sm:px-2 sm:py-1.5 text-left transition-colors hover:bg-subtle active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {userPhotoURL ? (
                <img
                  src={userPhotoURL}
                  alt={managerName || 'Profile'}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-full object-cover ring-1 ring-accent/50"
                />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-subtle font-mono text-[11px] font-bold text-accent-text">
                  {initials || <User className="h-3.5 w-3.5" />}
                </span>
              )}
              <span className="hidden sm:inline max-w-[120px] truncate text-xs font-semibold text-ink">
                {managerName || 'Profile'}
              </span>
            </button>
          )}

          {inActiveRoom ? (
            onLeaveRoom && (
              <button
                type="button"
                onClick={onLeaveRoom}
                className="cursor-pointer inline-flex h-9 w-9 sm:h-auto sm:w-auto sm:min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-input-line bg-surface p-0 sm:px-3.5 sm:py-1.5 text-xs font-semibold text-muted hover:text-crimson-strong hover:border-crimson/40 transition-colors"
                title="Leave auction room"
                aria-label="Leave auction room"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Leave Room</span>
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={onOpenCreate}
              className="bc-cta-shimmer cursor-pointer inline-flex min-h-[36px] sm:min-h-[40px] items-center justify-center whitespace-nowrap shrink-0 rounded-full bg-accent px-3.5 sm:px-5 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-accent-ink hover:bg-accent-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
            >
              <span className="sm:hidden">Host</span>
              <span className="hidden sm:inline">Host Room</span>
            </button>
          )}
        </div>
      </div>
      <div
        ref={progressRef}
        aria-hidden="true"
        className="bc-scroll-rail pointer-events-none absolute bottom-0 left-0 right-0 h-[2px]"
        style={{ transform: 'scaleX(0)' }}
      />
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
    { id: 'leaderboard', label: 'Ranks', icon: Trophy },
    { id: 'grid', label: 'Grid', icon: Grid3X3 },
    { id: 'oddoneout', label: 'Quiz', icon: HelpCircle },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="pb-safe fixed bottom-2 left-3 right-3 z-40 rounded-2xl border border-white/12 bg-surface/88 backdrop-blur-xl shadow-[0_12px_34px_rgba(0,0,0,0.58)] md:hidden transition-colors duration-200"
    >
      <div className="grid h-[54px] grid-cols-5 items-center gap-1 px-1.5">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`cursor-pointer relative flex h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl transition-all duration-200 active:scale-95 ${
                isActive
                  ? 'bg-accent-soft text-accent-text shadow-[inset_0_0_0_1px_rgba(var(--bc-spot-rgb),0.28)]'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className={`h-[18px] w-[18px] ${isActive ? 'bc-nav-pop' : ''}`} />
              <span className="text-[10px] font-semibold leading-none tracking-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
