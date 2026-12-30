import React, { useLayoutEffect, useRef, useState } from 'react';
import { GameCategory } from '../types';
import { soundFx } from '../utils/sound';

interface GenreTabsProps {
  categories: GameCategory[];
  activeCategory: GameCategory;
  onSelect: (category: GameCategory) => void;
}

export const GenreTabs: React.FC<GenreTabsProps> = ({
  categories,
  activeCategory,
  onSelect,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useLayoutEffect(() => {
    const measure = () => {
      const container = containerRef.current;
      const activeEl = tabRefs.current[activeCategory];
      if (!container || !activeEl) return;
      setPill({
        left: activeEl.offsetLeft,
        width: activeEl.offsetWidth,
        ready: true,
      });
    };

    measure();
    const ro = new ResizeObserver(measure);
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, [activeCategory, categories]);

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center gap-0.5 p-1 rounded-xl bg-black/45 border border-white/[0.09] shadow-[inset_0_2px_6px_rgba(0,0,0,0.55)] backdrop-blur-md overflow-x-auto no-scrollbar max-w-full"
      role="tablist"
      aria-label="Filter games by genre"
    >
      {/* Smooth Gliding Active Tab */}
      <div
        aria-hidden="true"
        className="hub-pill-glider pointer-events-none absolute top-1 bottom-1 left-0 rounded-lg hub-segment-active"
        style={{
          opacity: pill.ready ? 1 : 0,
          width: `${pill.width}px`,
          transform: `translateX(${pill.left}px)`,
        }}
      />

      {categories.map((cat) => {
        const active = activeCategory === cat;
        return (
          <button
            key={cat}
            ref={(el) => {
              tabRefs.current[cat] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              if (!active) {
                soundFx.uiNav();
                onSelect(cat);
              }
            }}
            className={`relative z-10 px-2.5 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold tracking-wide transition-colors duration-200 active:scale-[0.96] cursor-pointer whitespace-nowrap shrink-0 ${
              active ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {cat}
          </button>
        );
      })}
    </div>
  );
};
