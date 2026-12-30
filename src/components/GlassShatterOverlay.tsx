import React from 'react';

interface GlassShatterOverlayProps {
  stage: 'hairline' | 'shattered';
  variant: 'sold' | 'unsold';
  className?: string;
}

export const GlassShatterOverlay: React.FC<GlassShatterOverlayProps> = ({
  stage,
  variant,
  className = '',
}) => {
  const isUnsold = variant === 'unsold';
  const isShattered = stage === 'shattered';

  const crackStroke = isUnsold
    ? 'rgba(254, 226, 226, 0.92)'
    : 'rgba(240, 253, 255, 0.92)';
  const glowStroke = isUnsold
    ? 'rgba(244, 63, 94, 0.55)'
    : 'rgba(56, 189, 248, 0.52)';
  const paneFillBright = isUnsold
    ? 'rgba(255, 228, 230, 0.12)'
    : 'rgba(224, 242, 254, 0.13)';
  const paneFillSubtle = isUnsold
    ? 'rgba(244, 63, 94, 0.08)'
    : 'rgba(167, 243, 208, 0.08)';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 800 500"
      preserveAspectRatio="xMidYMid slice"
      className={`${
        isShattered ? 'bc-crack-shatter' : 'bc-crack-in'
      } pointer-events-none absolute inset-0 h-full w-full ${className}`}
    >
      {/* Translucent fractured glass facets when fully shattered */}
      {isShattered && (
        <g>
          <polygon points="392,205 336,142 296,178" fill={paneFillBright} />
          <polygon points="392,205 446,158 378,120" fill={paneFillSubtle} />
          <polygon points="392,205 466,246 446,158" fill={paneFillBright} />
          <polygon points="392,205 384,284 466,246" fill={paneFillSubtle} />
          <polygon points="392,205 324,258 384,284" fill={paneFillBright} />
          <polygon points="392,205 296,178 324,258" fill={paneFillSubtle} />
          <polygon points="336,142 268,78 214,132 296,178" fill={paneFillBright} opacity="0.7" />
          <polygon points="446,158 538,108 586,168 466,246" fill={paneFillBright} opacity="0.75" />
          <polygon points="324,258 242,336 168,284 296,178" fill={paneFillSubtle} opacity="0.8" />
          <polygon points="466,246 576,304 512,374 384,284" fill={paneFillBright} opacity="0.65" />
          {/* Dark missing impact chip right at the strike focal point */}
          <polygon
            points="386,196 402,199 406,213 391,218 379,209"
            fill="rgba(3, 7, 18, 0.45)"
            stroke="rgba(255, 255, 255, 0.95)"
            strokeWidth="1.8"
          />
        </g>
      )}

      {/* Colored stress aura behind the main fracture lines */}
      <g
        fill="none"
        stroke={glowStroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={isShattered ? 4.8 : 3.4}
        opacity={isShattered ? 0.42 : 0.3}
      >
        <path d="M392 205 L336 142 L268 78 L184 12" />
        <path d="M392 205 L446 158 L538 108 L668 34" />
        <path d="M392 205 L324 258 L242 336 L112 456" />
        <path d="M392 205 L466 246 L576 304 L742 406" />
        {isShattered && (
          <>
            <path d="M392 205 L384 284 L352 388 L322 496" />
            <path d="M392 205 L296 178 L178 148 L36 92" />
            <path d="M392 205 L488 194 L622 172 L784 198" />
          </>
        )}
      </g>

      {/* Primary razor-sharp glass fracture lines */}
      <g fill="none" stroke={crackStroke} strokeLinecap="round" strokeLinejoin="round">
        {/* Impact focal point ring */}
        <circle
          cx="392"
          cy="205"
          r={isShattered ? 13 : 8}
          fill={isUnsold ? 'rgba(248, 113, 113, 0.22)' : 'rgba(186, 230, 253, 0.22)'}
          stroke="rgba(255, 255, 255, 0.96)"
          strokeWidth="2"
        />

        {/* Core hairline & main radial spokes */}
        <path d="M392 205 L336 142 L268 78 L184 12" strokeWidth="2.3" />
        <path d="M336 142 L366 96 L382 22" strokeWidth="1.4" opacity="0.85" />
        <path d="M392 205 L446 158 L538 108 L668 34" strokeWidth="2.2" />
        <path d="M392 205 L466 246 L576 304 L742 406" strokeWidth="2.2" />
        <path d="M392 205 L324 258 L242 336 L112 456" strokeWidth="2.4" />
        <path d="M392 205 L384 284 L352 388 L322 496" strokeWidth="1.9" />
        <path d="M392 205 L296 178 L178 148 L36 92" strokeWidth="1.65" opacity="0.88" />
        <path d="M336 142 L392 146 L446 158" strokeWidth="1.2" opacity="0.75" />
        <path d="M324 258 L364 268 L384 284" strokeWidth="1.2" opacity="0.75" />

        {/* Expanded spiderweb cracks & concentric rings for full shatter */}
        {isShattered && (
          <>
            <path d="M392 205 L488 194 L622 172 L784 198" strokeWidth="2.0" />
            <path d="M392 205 L378 120 L398 42 L416 4" strokeWidth="1.75" opacity="0.9" />
            <path d="M446 158 L516 176 L586 168 L748 118" strokeWidth="1.5" opacity="0.82" />
            <path d="M466 246 L446 324 L478 442 L494 496" strokeWidth="1.5" opacity="0.82" />
            <path d="M324 258 L228 242 L114 268 L14 244" strokeWidth="1.6" opacity="0.85" />
            <path d="M268 78 L214 132 L134 194 L18 206" strokeWidth="1.35" opacity="0.75" />
            <path d="M538 108 L556 54 L608 8" strokeWidth="1.35" opacity="0.75" />
            <path d="M576 304 L652 292 L786 318" strokeWidth="1.4" opacity="0.76" />
            <path d="M242 336 L254 416 L224 492" strokeWidth="1.35" opacity="0.74" />

            {/* Inner tempered-glass spiderweb rings */}
            <path
              d="M336 142 L378 120 L446 158 L488 194 L466 246 L384 284 L324 258 L296 178 Z"
              strokeWidth="1.25"
              opacity="0.78"
            />
            <path
              d="M268 78 L366 96 L464 82 L538 108 L586 168 L622 232 L576 304 L512 374 L446 324 L352 388 L242 336 L168 284 L178 148 L214 132 Z"
              strokeWidth="1.15"
              opacity="0.62"
            />
          </>
        )}
      </g>
    </svg>
  );
};
