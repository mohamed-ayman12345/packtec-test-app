import React from 'react';

interface PackTecLogoProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'watermark';
  variant?: 'light' | 'dark' | 'auto';
  showText?: boolean;
  emblemOnly?: boolean;
}

export const PackTecLogo: React.FC<PackTecLogoProps> = ({
  className = '',
  size = 'md',
  variant = 'auto',
  showText = true,
  emblemOnly = false,
}) => {
  // Height sizing
  const logoHeight = {
    xs: 'h-6',
    sm: 'h-8',
    md: 'h-11',
    lg: 'h-14',
    xl: 'h-20',
    '2xl': 'h-28',
    watermark: 'h-96 w-96',
  }[size];

  const emblemHeight = {
    xs: 'h-6',
    sm: 'h-8',
    md: 'h-10',
    lg: 'h-14',
    xl: 'h-20',
    '2xl': 'h-28',
    watermark: 'h-96 w-96',
  }[size];

  // Decide image based on variant
  // 'dark' = for dark backgrounds (white 'Pack-tec' text)
  // 'light' = for light backgrounds (graphite 'Pack-tec' text)
  const logoSrc =
    variant === 'dark'
      ? '/assets/packtec_logo_white_text.png'
      : '/assets/packtec_logo_transparent.png';

  // If emblem only requested
  if (emblemOnly || !showText) {
    return (
      <div className={`inline-flex items-center shrink-0 ${className}`}>
        <img
          src="/assets/packtec_emblem_transparent.png"
          alt="Pack-tec"
          className={`${emblemHeight} w-auto object-contain select-none`}
          draggable={false}
        />
      </div>
    );
  }

  // Full logo (pt monogram + Pack-tec wordmark) - 100% transparent, NO white background box
  return (
    <div className={`inline-flex items-center shrink-0 ${className}`}>
      <img
        src={logoSrc}
        alt="Pack-tec - Paper Converting Industries"
        className={`${logoHeight} w-auto object-contain select-none`}
        draggable={false}
      />
    </div>
  );
};
