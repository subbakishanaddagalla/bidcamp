import React, { useEffect, useState } from 'react';
import { FRANCHISE_MAP } from '../data/teams.ts';
import type { TeamCode } from '../shared/types.ts';

export function getTeamLogoUrl(teamCode: TeamCode): string {
  return `/src/assets/logos/${teamCode.toLowerCase()}.png`;
}

interface TeamCrestProps {
  teamCode: TeamCode;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const TeamCrest: React.FC<TeamCrestProps> = ({ teamCode, size = 'md', className = '' }) => {
  const f = FRANCHISE_MAP[teamCode];
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [teamCode]);

  const dims =
    size === 'xs'
      ? 'h-7 w-7 text-[10px] p-0.5'
      : size === 'sm'
        ? 'h-9 w-9 text-xs p-1'
        : size === 'lg'
          ? 'h-16 w-16 text-lg p-1.5'
          : 'h-11 w-11 text-sm p-1';

  if (failed) {
    return (
      <div
        className={`${dims} ${className} font-display inline-flex shrink-0 items-center justify-center rounded-md font-bold tracking-wide text-white shadow-sm`}
        style={{
          background: `linear-gradient(135deg, ${f.primaryColor} 0%, #0F172A 130%)`,
          border: `1px solid ${f.primaryColor}80`,
        }}
        title={f.name}
      >
        {teamCode}
      </div>
    );
  }

  return (
    <div
      className={`${dims} ${className} inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#F8FAFC] shadow-sm`}
      style={{
        border: `1.5px solid ${f.primaryColor}90`,
      }}
      title={f.name}
    >
      <img
        src={getTeamLogoUrl(teamCode)}
        alt={`${f.name} logo`}
        loading="eager"
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-full object-contain"
      />
    </div>
  );
};
