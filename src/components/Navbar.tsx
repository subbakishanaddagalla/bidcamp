import React from 'react';
import { Gavel, Users, Grid3X3, HelpCircle } from 'lucide-react';

export type AppView = 'home' | 'rooms' | 'auction' | 'grid' | 'oddoneout';

interface NavbarProps {
  activeView: AppView;
  inActiveRoom: boolean;
  onNavigate: (view: AppView) => void;
  onOpenCreate: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeView,
  inActiveRoom,
  onNavigate,
  onOpenCreate,
}) => {
  const navItems: { id: AppView; label: string }[] = [
    { id: inActiveRoom ? 'auction' : 'home', label: inActiveRoom ? 'Auction Room' : 'Auction' },
    { id: 'rooms', label: 'Live Rooms' },
    { id: 'grid', label: 'Cricket Grid' },
    { id: 'oddoneout', label: 'Odd One Out' },
  ];

  return (
    <header className="sticky top-0 z-40 h-14 sm:h-16 border-b border-white/[0.08] bg-[#080E1A]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display cursor-pointer whitespace-nowrap shrink-0 text-2xl font-bold tracking-wide text-[#F8FAFC] transition-colors hover:text-[#F59E0B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B]"
        >
          BidCamp
        </button>

        {/* Zone 2: Clean Single-Line Nav Links (desktop) */}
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
                className={`cursor-pointer whitespace-nowrap shrink-0 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] ${
                  isActive
                    ? 'border-b-2 border-[#F59E0B] text-[#F8FAFC]'
                    : 'border-b-2 border-transparent text-[#94A3B8] hover:text-[#F8FAFC]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenCreate}
            className="cursor-pointer whitespace-nowrap shrink-0 rounded-lg bg-[#F59E0B] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#080E1A] transition-colors hover:bg-[#FBBF24] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F59E0B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080E1A]"
          >
            New Auction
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
    { id: inActiveRoom ? 'auction' : 'home', label: inActiveRoom ? 'Room' : 'Auction', icon: Gavel },
    { id: 'rooms', label: 'Rooms', icon: Users },
    { id: 'grid', label: 'Grid', icon: Grid3X3 },
    { id: 'oddoneout', label: 'Quiz', icon: HelpCircle },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.1] bg-[#0B1222]/95 backdrop-blur-md pb-safe md:hidden"
    >
      <div className="grid h-14 grid-cols-4 items-center">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`cursor-pointer flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-[#F59E0B]' : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <Icon className="h-[19px] w-[19px]" />
              <span className="text-[11px] font-medium leading-none">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
