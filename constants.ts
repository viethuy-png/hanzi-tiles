import {SpriteConfig} from './utils/helper';

/**
 * Configuration for Hanzi Tiles.
 * All gameplay tuning, layout metrics, and thematic values live here.
 */
export const CONFIG = {
  // Preserved template key
  playerSprite: {
    value: undefined as SpriteConfig | undefined,
    type: 'sprite',
    label: 'Player Sprite',
    group: 'Visuals',
  },

  // Core game initialization values
  title: {
    value: 'Hanzi Tiles',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  baseCanvasWidth: {
    value: 1600,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 900,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },
  portraitCanvasWidth: {
    value: 720,
    type: 'number',
    label: 'Portrait Canvas Width',
    group: 'GAME',
  },
  portraitCanvasHeight: {
    value: 1200,
    type: 'number',
    label: 'Portrait Canvas Height',
    group: 'GAME',
  },

  // System Constants for the simulation loop
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // Thematic elements enforcing the sunlit porcelain aesthetic
  backgroundColor: {
    value: '#F7F3E8',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#1F7A63',
    type: 'color',
    label: 'Primary Jade Color',
    group: 'THEME',
  },
  fontFamily: {
    value:
      '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Avenir Next", "Segoe UI", system-ui, sans-serif',
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },

  // Audio levels
  defaultMusicVolume: {
    value: 0.35,
    type: 'number',
    label: 'Default Music Volume',
    group: 'AUDIO',
  },
  defaultSfxVolume: {
    value: 0.7,
    type: 'number',
    label: 'Default SFX Volume',
    group: 'AUDIO',
  },

  // Rules & Difficulty Levers
  baseStageTimeSec: {
    value: 180,
    type: 'number',
    label: 'Stage 1 Time Limit (s)',
    group: 'Rules',
  },
  stageTimeIncrementSec: {
    value: 30,
    type: 'number',
    label: 'Extra Time Per Stage (s)',
    group: 'Rules',
  },
  startingHints: {
    value: 3,
    type: 'number',
    label: 'Starting Hints',
    group: 'Rules',
  },
  baseMatchPoints: {
    value: 100,
    type: 'number',
    label: 'Base Match Points',
    group: 'Rules',
  },
  comboWindowSec: {
    value: 6.5,
    type: 'number',
    label: 'Combo Window (s)',
    group: 'Rules',
  },
  maxComboMultiplier: {
    value: 5,
    type: 'number',
    label: 'Max Combo Multiplier',
    group: 'Rules',
  },
  noPinyinBonusPct: {
    value: 25,
    type: 'number',
    label: 'No-Pinyin Bonus (%)',
    group: 'Rules',
  },
  assistTimeBonusPct: {
    value: 20,
    type: 'number',
    label: 'Assist Timer Bonus (%)',
    group: 'Rules',
  },
  showPinyinDefault: {
    value: true,
    type: 'boolean',
    label: 'Show Pinyin By Default',
    group: 'Rules',
  },
  relaxedModeDefault: {
    value: false,
    type: 'boolean',
    label: 'Relaxed Study Default',
    group: 'Rules',
  },

  // Grid & Porcelain Tile Geometry
  tileAspectRatio: {
    value: 0.82,
    type: 'number',
    label: 'Tile Width/Height Ratio',
    group: 'Grid',
  },
  layerOffsetXRatio: {
    value: 0.085,
    type: 'number',
    label: 'Layer 2.5D Offset X Ratio',
    group: 'Grid',
  },
  layerOffsetYRatio: {
    value: 0.085,
    type: 'number',
    label: 'Layer 2.5D Offset Y Ratio',
    group: 'Grid',
  },
  boardPaddingX: {
    value: 84,
    type: 'number',
    label: 'Board Horizontal Padding',
    group: 'Grid',
  },
  boardPaddingTop: {
    value: 96,
    type: 'number',
    label: 'Board Top Padding',
    group: 'Grid',
  },
  boardPaddingBottom: {
    value: 54,
    type: 'number',
    label: 'Board Bottom Padding',
    group: 'Grid',
  },
  portraitBoardPaddingX: {
    value: 22,
    type: 'number',
    label: 'Portrait Board Horizontal Padding',
    group: 'Grid',
  },
  portraitBoardPaddingTop: {
    value: 66,
    type: 'number',
    label: 'Portrait Board Top Padding',
    group: 'Grid',
  },
  portraitBoardPaddingBottom: {
    value: 26,
    type: 'number',
    label: 'Portrait Board Bottom Padding',
    group: 'Grid',
  },
  portraitMaxTileH: {
    value: 214,
    type: 'number',
    label: 'Portrait Max Tile Height',
    group: 'Grid',
  },
  hoverLiftPx: {
    value: 4,
    type: 'number',
    label: 'Hover Lift (px)',
    group: 'Grid',
  },
  selectLiftPx: {
    value: 9,
    type: 'number',
    label: 'Select Lift (px)',
    group: 'Grid',
  },

  // Touch Ergonomics
  touchTapForgivenessPx: {
    value: 14,
    type: 'number',
    label: 'Touch Tap Forgiveness (px)',
    group: 'CONTROLS',
  },
  portraitTouchTapForgivenessPx: {
    value: 18,
    type: 'number',
    label: 'Portrait Touch Tap Forgiveness (px)',
    group: 'CONTROLS',
  },
};

// Merge customized config values if present (injected by Playground)
const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

/**
 * Type helper for reading values in game code
 */
export type ConfigKey = keyof typeof CONFIG;

/**
 * Gets a configuration value by key.
 * @param key The configuration key.
 * @return The configuration value.
 */
export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

/**
 * Optional presets
 */
export const PRESETS = {};

/**
 * Rich sunlit porcelain & jade thematic palette.
 */
export const THEME = {
  fontFamily:
    '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Be Vietnam Pro", "Inter", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif',
  vietnameseFontFamily:
    '"Be Vietnam Pro", "Inter", system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif',
  bgWarmTop: '#FCF8EE',
  bgSageBottom: '#E3EFE7',
  bgLatticeStroke: 'rgba(46, 102, 86, 0.065)',
  bgBlossomAccent: 'rgba(224, 106, 86, 0.075)',
  bgGoldAccent: 'rgba(217, 154, 42, 0.08)',

  // Porcelain Tile Surfaces
  tileFaceTop: '#FFFEF9',
  tileFaceBottom: '#F5EFE1',
  tileBlockedTop: '#E4ECE9',
  tileBlockedBottom: '#D6E1DD',
  tileBorderOpen: '#C8BFA8',
  tileBorderBlocked: '#B5C4BF',
  tileBevelJade: '#2D635A',
  tileBevelJadeDark: '#1E4640',
  tileBevelSide: '#417D72',
  tileShadow: 'rgba(22, 52, 46, 0.22)',
  tileShadowSelected: 'rgba(217, 138, 28, 0.36)',

  // Ink & Highlights
  inkPrimary: '#1A2D29',
  inkSecondary: '#47615A',
  inkBlocked: '#6E827C',
  goldGlow: '#E89F24',
  goldLight: '#FBE3A1',
  jadeGlow: '#1F8A65',
  jadeLight: '#A8E6CE',
  coralError: '#E05A47',
  coralLight: '#FAD3CC',
  focusRing: '#2A72C5',

  // Mandarin Tone Color Coding (Colorblind-safe + explicit numbers)
  tones: {
    1: {
      name: 'Tone 1',
      label: '1',
      contour: 'ˉ',
      color: '#D95344',
      softBg: '#FCEBE8',
      text: '#A53226',
    },
    2: {
      name: 'Tone 2',
      label: '2',
      contour: 'ˊ',
      color: '#D48315',
      softBg: '#FDF3DF',
      text: '#9B5B08',
    },
    3: {
      name: 'Tone 3',
      label: '3',
      contour: 'ˇ',
      color: '#1C8560',
      softBg: '#E4F6EE',
      text: '#115D42',
    },
    4: {
      name: 'Tone 4',
      label: '4',
      contour: 'ˋ',
      color: '#2A67C2',
      softBg: '#E8F0FC',
      text: '#1B498F',
    },
    5: {
      name: 'Neutral',
      label: '·',
      contour: '·',
      color: '#5B6E7D',
      softBg: '#EDF1F4',
      text: '#3F4E5B',
    },
  } as Record<
    1 | 2 | 3 | 4 | 5,
    {
      name: string;
      label: string;
      contour: string;
      color: string;
      softBg: string;
      text: string;
    }
  >,
} as const;

export const TOTAL_STAGES = 13;
