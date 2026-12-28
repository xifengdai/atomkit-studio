import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Zap } from 'lucide-react';
import { cn } from '../lib/format';
import { useT } from '../i18n';

interface QuickPromptsProps {
  prompts: readonly string[];
  disabled: boolean;
  onSelect: (prompt: string) => void;
}

interface OverflowState {
  left: boolean;
  right: boolean;
}

export function QuickPrompts({ prompts, disabled, onSelect }: QuickPromptsProps) {
  const t = useT();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [overflow, setOverflow] = useState<OverflowState>({ left: false, right: false });

  const updateOverflow = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const next: OverflowState = {
      left: scroller.scrollLeft > 1,
      right: scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1,
    };
    setOverflow((current) =>
      current.left === next.left && current.right === next.right ? current : next,
    );
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const track = trackRef.current;
    if (!scroller) return undefined;

    updateOverflow();
    const frame = window.requestAnimationFrame(updateOverflow);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateOverflow);
    observer?.observe(scroller);
    if (track) observer?.observe(track);
    window.addEventListener('resize', updateOverflow);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', updateOverflow);
    };
  }, [prompts, updateOverflow]);

  function scrollByStep(direction: -1 | 1): void {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const distance = Math.max(96, Math.round(scroller.clientWidth * 0.6));
    scroller.scrollBy({ left: direction * distance, behavior: 'smooth' });
  }

  return (
    <div className={cn('quick-prompts-shell', overflow.left && 'can-scroll-left', overflow.right && 'can-scroll-right')}>
      <div className="quick-prompts" ref={scrollerRef} onScroll={updateOverflow}>
        <div className="quick-prompts-track" ref={trackRef}>
          {prompts.map((prompt) => (
            <button key={prompt} type="button" onClick={() => onSelect(prompt)} disabled={disabled}>
              <Zap size={12} /> {t(prompt)}
            </button>
          ))}
        </div>
      </div>
      {overflow.left && (
        <button
          type="button"
          className="quick-prompts-nav quick-prompts-nav-left"
          aria-label={t('向左查看更多快捷指令')}
          onClick={() => scrollByStep(-1)}
        >
          <ChevronLeft size={15} />
        </button>
      )}
      {overflow.right && (
        <button
          type="button"
          className="quick-prompts-nav quick-prompts-nav-right"
          aria-label={t('向右查看更多快捷指令')}
          onClick={() => scrollByStep(1)}
        >
          <ChevronRight size={15} />
        </button>
      )}
    </div>
  );
}
