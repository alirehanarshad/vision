import React from 'react';

interface BrandLogoProps {
  height?: number;
}

/**
 * Transparent monochrome VISION wordmark logo.
 */
export function BrandLogo({ height = 22 }: BrandLogoProps) {
  return (
    <img
      src="./assets/vision-logo.png"
      alt="VISION"
      style={{ height: `${height}px`, width: 'auto' }}
      className="block select-none object-contain shrink-0"
      draggable={false}
    />
  );
}
