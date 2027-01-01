import {
  CornerDockAutoHideMode,
  GridDensity,
  HubAccentId,
  HubPreferences,
} from '../types';
import { GameSortMode } from './hubCatalog';

export interface AccentPreset {
  id: HubAccentId;
  label: string;
  swatchFrom: string;
  swatchTo: string;
  accent: string;
  accentBright: string;
  red: string;
  border: string;
  glowRgb: string;
}

export const HUB_ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'ember',
    label: 'Molten Ember',
    swatchFrom: '#ff2229',
    swatchTo: '#ff8a2b',
    accent: '#ff5a00',
    accentBright: '#ff8a2b',
    red: '#ff2229',
    border: 'rgba(255, 92, 24, 0.45)',
    glowRgb: '255, 90, 0',
  },
  {
    id: 'gold',
    label: 'Solar Gold',
    swatchFrom: '#f59e0b',
    swatchTo: '#fde047',
    accent: '#eab308',
    accentBright: '#fde047',
    red: '#d97706',
    border: 'rgba(250, 204, 21, 0.48)',
    glowRgb: '250, 204, 21',
  },
  {
    id: 'cobalt',
    label: 'Cobalt Pulse',
    swatchFrom: '#2563eb',
    swatchTo: '#38bdf8',
    accent: '#3b82f6',
    accentBright: '#38bdf8',
    red: '#2563eb',
    border: 'rgba(56, 189, 248, 0.48)',
    glowRgb: '59, 130, 246',
  },
  {
    id: 'emerald',
    label: 'Track Emerald',
    swatchFrom: '#059669',
    swatchTo: '#34d399',
    accent: '#10b981',
    accentBright: '#34d399',
    red: '#059669',
    border: 'rgba(52, 211, 153, 0.48)',
    glowRgb: '16, 185, 129',
  },
  {
    id: 'crimson',
    label: 'Apex Crimson',
    swatchFrom: '#be123c',
    swatchTo: '#fb7185',
    accent: '#e11d48',
    accentBright: '#fb7185',
    red: '#be123c',
    border: 'rgba(251, 113, 133, 0.48)',
    glowRgb: '225, 29, 72',
  },
  {
    id: 'neon-violet',
    label: 'Cyber Violet',
    swatchFrom: '#9333ea',
    swatchTo: '#c084fc',
    accent: '#a855f7',
    accentBright: '#c084fc',
    red: '#7e22ce',
    border: 'rgba(192, 132, 252, 0.48)',
    glowRgb: '168, 85, 247',
  },
  {
    id: 'arctic-cyan',
    label: 'Arctic Ice',
    swatchFrom: '#0891b2',
    swatchTo: '#67e8f9',
    accent: '#06b6d4',
    accentBright: '#67e8f9',
    red: '#0e7490',
    border: 'rgba(103, 232, 249, 0.48)',
    glowRgb: '6, 182, 212',
  },
  {
    id: 'toxic-lime',
    label: 'Hyper Lime',
    swatchFrom: '#65a30d',
    swatchTo: '#bef264',
    accent: '#84cc16',
    accentBright: '#bef264',
    red: '#4d7c0f',
    border: 'rgba(190, 242, 100, 0.48)',
    glowRgb: '132, 204, 22',
  },
  {
    id: 'obsidian-rose',
    label: 'Midnight Sakura',
    swatchFrom: '#db2777',
    swatchTo: '#f9a8d4',
    accent: '#ec4899',
    accentBright: '#f9a8d4',
    red: '#be185d',
    border: 'rgba(249, 168, 212, 0.48)',
    glowRgb: '236, 72, 153',
  },
];

const VALID_ACCENTS = new Set<HubAccentId>([
  'ember',
  'gold',
  'cobalt',
  'emerald',
  'crimson',
  'neon-violet',
  'arctic-cyan',
  'toxic-lime',
  'obsidian-rose',
]);
const VALID_DENSITIES = new Set<GridDensity>(['comfortable', 'large', 'compact']);
const VALID_DOCK_MODES = new Set<CornerDockAutoHideMode>(['fast', 'normal', 'relaxed', 'hover-only']);
const VALID_SORT_MODES = new Set<GameSortMode>(['featured', 'most-played', 'top-score', 'alphabetical']);

export function createDefaultPreferences(): HubPreferences {
  return {
    accent: 'ember',
    gridDensity: 'comfortable',
    showSpotlight: true,
    autoCycleSpotlight: true,
    cardTiltEnabled: true,
    ambientEffects: true,
    reducedMotion: false,
    uiVolume: 80,
    hoverSounds: true,
    cornerDockAutoHide: 'normal',
    defaultSortMode: 'featured',
  };
}

export function clampUiVolume(value: number): number {
  if (!Number.isFinite(value)) return 80;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function validatePreferences(raw: unknown): HubPreferences {
  const base = createDefaultPreferences();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const accent: HubAccentId =
    typeof obj.accent === 'string' && VALID_ACCENTS.has(obj.accent as HubAccentId)
      ? (obj.accent as HubAccentId)
      : base.accent;

  const gridDensity: GridDensity =
    typeof obj.gridDensity === 'string' && VALID_DENSITIES.has(obj.gridDensity as GridDensity)
      ? (obj.gridDensity as GridDensity)
      : base.gridDensity;

  const cornerDockAutoHide: CornerDockAutoHideMode =
    typeof obj.cornerDockAutoHide === 'string' &&
    VALID_DOCK_MODES.has(obj.cornerDockAutoHide as CornerDockAutoHideMode)
      ? (obj.cornerDockAutoHide as CornerDockAutoHideMode)
      : base.cornerDockAutoHide;

  const defaultSortMode: GameSortMode =
    typeof obj.defaultSortMode === 'string' && VALID_SORT_MODES.has(obj.defaultSortMode as GameSortMode)
      ? (obj.defaultSortMode as GameSortMode)
      : base.defaultSortMode;

  return {
    accent,
    gridDensity,
    showSpotlight: typeof obj.showSpotlight === 'boolean' ? obj.showSpotlight : base.showSpotlight,
    autoCycleSpotlight:
      typeof obj.autoCycleSpotlight === 'boolean' ? obj.autoCycleSpotlight : base.autoCycleSpotlight,
    cardTiltEnabled:
      typeof obj.cardTiltEnabled === 'boolean' ? obj.cardTiltEnabled : base.cardTiltEnabled,
    ambientEffects:
      typeof obj.ambientEffects === 'boolean' ? obj.ambientEffects : base.ambientEffects,
    reducedMotion:
      typeof obj.reducedMotion === 'boolean' ? obj.reducedMotion : base.reducedMotion,
    uiVolume: typeof obj.uiVolume === 'number' ? clampUiVolume(obj.uiVolume) : base.uiVolume,
    hoverSounds: typeof obj.hoverSounds === 'boolean' ? obj.hoverSounds : base.hoverSounds,
    cornerDockAutoHide,
    defaultSortMode,
  };
}

export function getCornerDockTimings(mode: CornerDockAutoHideMode): {
  initialDelayMs: number;
  leaveDelayMs: number;
  startHidden: boolean;
} {
  switch (mode) {
    case 'fast':
      return { initialDelayMs: 1500, leaveDelayMs: 400, startHidden: false };
    case 'relaxed':
      return { initialDelayMs: 5000, leaveDelayMs: 900, startHidden: false };
    case 'hover-only':
      return { initialDelayMs: 0, leaveDelayMs: 350, startHidden: true };
    case 'normal':
    default:
      return { initialDelayMs: 3000, leaveDelayMs: 600, startHidden: false };
  }
}

export function getLibraryGridClasses(density: GridDensity, layout: 'console' | 'deck' = 'console'): string {
  if (layout === 'deck') {
    switch (density) {
      case 'large':
        return 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5';
      case 'compact':
        return 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5 gap-3.5';
      case 'comfortable':
      default:
        return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4';
    }
  }

  switch (density) {
    case 'large':
      return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6';
    case 'compact':
      return 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4';
    case 'comfortable':
    default:
      return 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5';
  }
}

export function getLibraryGridColumnCount(density: GridDensity): number {
  switch (density) {
    case 'large':
      return 3;
    case 'compact':
      return 5;
    case 'comfortable':
    default:
      return 4;
  }
}

export function getAccentPreset(id: HubAccentId): AccentPreset {
  return HUB_ACCENT_PRESETS.find((p) => p.id === id) ?? HUB_ACCENT_PRESETS[0];
}
