import React, { useEffect, useRef, useState } from 'react';
import { getSvgPath } from 'figma-squircle';

interface SquircleSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  cornerRadius?: number;
  cornerSmoothing?: number;
  children: React.ReactNode;
}

/**
 * Applies smooth Figma/iOS squircle geometry using the already-installed figma-squircle package.
 * Gracefully falls back to standard border-radius prior to ResizeObserver measurement.
 */
export const SquircleSurface: React.FC<SquircleSurfaceProps> = ({
  cornerRadius = 18,
  cornerSmoothing = 0.72,
  style,
  className,
  children,
  ...rest
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      if (w > 0 && h > 0) setSize({ w, h });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const clipPath = size
    ? `path('${getSvgPath({
        width: size.w,
        height: size.h,
        cornerRadius: Math.min(cornerRadius, size.w / 2, size.h / 2),
        cornerSmoothing,
      })}')`
    : undefined;

  return (
    <div
      ref={ref}
      className={className}
      style={{
        borderRadius: cornerRadius,
        clipPath,
        ...style,
      }}
      {...rest}
    >
      {children}
    </div>
  );
};
