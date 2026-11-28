import React from 'react';

export interface MapPinPopoverProps {
  /** Pin center as a percentage of the map content width. */
  x: number;
  /** Pin center as a percentage of the map content height. */
  y: number;
  /** Intended popover width in pixels (the popover shrinks on narrow maps). */
  width?: number;
  /** Distance between the pin center and the popover. */
  gap?: number;
  /** Minimum distance kept from the map edges. */
  edge?: number;
  className?: string;
  id?: string;
  children: React.ReactNode;
}

/**
 * Popover for a percentage-positioned map pin.
 *
 * Rendered as a direct child of the map content box (not the pin wrapper), so
 * percentages resolve against the map itself and `clamp()` can keep the card
 * fully inside the frame on every breakpoint — including pins on the edges.
 * It opens on the roomier side of the pin and caps its height to that side.
 */
export const MapPinPopover: React.FC<MapPinPopoverProps> = ({
  x,
  y,
  width = 208,
  gap = 26,
  edge = 8,
  className = '',
  id,
  children,
}) => {
  const openAbove = y >= 50;
  const left = `clamp(${edge}px, calc(${x}% - ${width / 2}px), calc(100% - ${width + edge}px))`;
  const popoverWidth = `min(${width}px, calc(100% - ${edge * 2}px))`;
  const heightLimit = openAbove
    ? `calc(${y}% - ${gap + edge}px)`
    : `calc(100% - ${y}% - ${gap + edge}px)`;
  const vertical = openAbove
    ? { bottom: `calc(100% - ${y}% + ${gap}px)` }
    : { top: `calc(${y}% + ${gap}px)` };

  return (
    <div
      id={id}
      data-testid="map-pin-popover"
      className={`absolute z-40 overflow-y-auto overscroll-contain ${className}`}
      style={{
        left,
        width: popoverWidth,
        maxHeight: heightLimit,
        ...vertical,
      }}
    >
      {children}
    </div>
  );
};
