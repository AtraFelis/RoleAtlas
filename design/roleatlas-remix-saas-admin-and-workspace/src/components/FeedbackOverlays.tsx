import React from 'react';
import type { ToastItem, TooltipPayload } from '../types/roleAtlas';

interface FeedbackOverlaysProps {
  tooltip: TooltipPayload | null;
  toasts: ToastItem[];
}

export const FeedbackOverlays: React.FC<FeedbackOverlaysProps> = ({
  tooltip,
  toasts,
}) => {
  const pad = 14;
  const estWidth = 260;
  const estHeight = 86;

  let tx = 0;
  let ty = 0;
  if (tooltip && typeof window !== 'undefined') {
    tx = tooltip.x + 16;
    ty = tooltip.y - estHeight - 12;
    if (tx + estWidth + pad > window.innerWidth) {
      tx = tooltip.x - estWidth - 16;
    }
    if (ty < pad) {
      ty = tooltip.y + 18;
    }
  }

  return (
    <>
      <div
        className={`chart-tooltip${tooltip ? ' is-visible' : ''}`}
        role="status"
        aria-hidden={!tooltip}
        style={
          tooltip
            ? { transform: `translate3d(${Math.round(tx)}px, ${Math.round(ty)}px, 0)` }
            : undefined
        }
      >
        {tooltip && (
          <>
            <div className="chart-tooltip__title">{tooltip.title}</div>
            <div className="chart-tooltip__body">{tooltip.body}</div>
            {tooltip.meta && (
              <div className="chart-tooltip__meta">{tooltip.meta}</div>
            )}
          </>
        )}
      </div>

      <div className="toast-host" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="ra-toast">
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
};
