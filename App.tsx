// tslint:disable
/* eslint-disable */
import {
  Clock,
  HelpCircle,
  Home,
  Info,
  Menu,
  Package,
  Play,
  RotateCw,
  Sparkles,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  BoardLayoutMetrics,
  BoardOrientation,
  BoardTile,
  computeBoardMetrics,
  findNextFreeTileInDirection,
  generateSolvableBoard,
  getAvailablePairs,
  getFreeTiles,
  getTileScreenRect,
  hitTestTile,
  relayoutTilesForOrientation,
  reshuffleRemainingTiles,
  tilesFormValidPair,
} from './boardEngine';
import {
  ClearingTileEffect,
  drawBoardScene,
  FloatingPopup,
  MatchArcEffect,
  PetalParticle,
} from './boardRenderer';
import {getConfig, THEME, TOTAL_STAGES} from './constants';
import {
  clearMergedVocabStorage,
  CustomDeck,
  downloadSampleVocabFile,
  loadCustomDecks,
  loadMergedVocab,
  parseAndMergeVocabJson,
  parseCustomVocabText,
  ParseImportResult,
  saveCustomDecks,
  saveMergedVocab,
  StageDeckNumber,
} from './customVocab';
import {
  getDeckForStage,
  getMergedVocabDecks,
  getVocabMeaning,
  initMandarinSpeech,
  LearningMode,
  loadLocalProgress,
  LocalProgress,
  playMandarinToneChime,
  playMatchComboChord,
  saveLocalProgress,
  speakMandarinLocal,
  TOTAL_LEXICON_COUNT,
  unlockMandarinSpeech,
  VocabItem,
} from './hanziData';
import {initPwaAndMobileShell} from './pwaSetup';
import {createTouchState, useTouchMode} from './TouchControls';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  createFixedStepper,
  formatTime,
  gameAudio,
  GameState,
  MenuOverlay,
  prepareCanvas,
  useAssets,
  useInput,
  useIsMobile,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

// 100% offline bundle — zero external audio/image/font URLs.
const BACKGROUND_MUSIC_URL = '';
const ASSETS_MANIFEST: Record<string, string> = {};

interface CustomWindow extends Window {
  canHandleBackKey?: boolean;
}

interface MatchBannerState {
  vocab: VocabItem;
  points: number;
  combo: number;
  id: number;
}

interface SimulationRefs {
  tiles: BoardTile[];
  metrics: BoardLayoutMetrics;
  freeIdSet: Set<string>;
  selectedId: string | null;
  hoveredId: string | null;
  focusedId: string | null;
  hintPairIds: [string, string] | null;
  hintHighlightTimer: number;
  particles: PetalParticle[];
  arcs: MatchArcEffect[];
  clearingTiles: ClearingTileEffect[];
  popups: FloatingPopup[];
  timeSec: number;
  stageElapsedSec: number;
  stageTimerSec: number;
  lastDisplayedSec: number;
  comboCount: number;
  comboTimer: number;
  prevNavDir: {left: boolean; right: boolean; up: boolean; down: boolean};
  prevConfirm: boolean;
}

const LEARNING_MODE_OPTIONS: Array<{
  id: LearningMode;
  label: string;
  shortLabel: string;
  compactLabel: string;
  desc: string;
}> = [
  {
    id: 'hanzi-english',
    label: 'Hanzi ↔ English',
    shortLabel: '字↔EN',
    compactLabel: 'EN',
    desc: 'Pair Chinese characters with English meanings',
  },
  {
    id: 'hanzi-vietnamese',
    label: 'Hanzi ↔ Vietnamese',
    shortLabel: '字↔VI',
    compactLabel: 'VI',
    desc: 'Pair Chinese characters with Vietnamese meanings',
  },
  {
    id: 'pinyin-vietnamese',
    label: 'Pinyin ↔ Vietnamese',
    shortLabel: 'PY↔VI',
    compactLabel: 'PY-VI',
    desc: 'Pair phonetic pinyin with Vietnamese meanings',
  },
  {
    id: 'hanzi-pinyin',
    label: 'Hanzi ↔ Pinyin',
    shortLabel: '字↔PY',
    compactLabel: 'PY',
    desc: 'Pair Chinese characters with phonetic pinyin',
  },
  {
    id: 'beginner',
    label: 'Beginner Pair',
    shortLabel: 'Pair',
    compactLabel: 'Pair',
    desc: 'Match identical Chinese character tiles',
  },
];

function getGlossaryTabLabel(stage: number, name: string): string {
  switch (stage) {
    case 5:
      return 'Điện CN';
    case 6:
      return 'Nước Thải';
    case 7:
      return 'Đo Lường';
    case 8:
      return 'Dụng Cụ';
    case 9:
      return 'Xưởng';
    case 10:
      return 'Bảo Trì';
    case 11:
      return 'Văn Phòng';
    case 12:
      return 'An Toàn';
    case 13:
      return 'Kho & QC';
    default:
      return name;
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stepperRef = useRef<ReturnType<typeof createFixedStepper>>();
  const lastCancelRef = useRef(false);

  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');

  // --- ASSETS ---
  const {isReady: assetsReady} = useAssets(ASSETS_MANIFEST);

  // Responsive orientation detection (portrait mobile vs landscape/desktop)
  const [isPortrait, setIsPortrait] = useState<boolean>(
    () =>
      typeof window !== 'undefined' && window.innerHeight > window.innerWidth,
  );
  const orientation: BoardOrientation = isPortrait ? 'portrait' : 'landscape';
  const orientationRef = useRef<BoardOrientation>(orientation);
  orientationRef.current = orientation;

  const canvasWidth = (
    isPortrait
      ? getConfig('portraitCanvasWidth')
      : getConfig('baseCanvasWidth')
  ) as number;
  const canvasHeight = (
    isPortrait
      ? getConfig('portraitCanvasHeight')
      : getConfig('baseCanvasHeight')
  ) as number;

  const computeMetricsForOrientation = useCallback(
    (tiles: BoardTile[], orient: BoardOrientation): BoardLayoutMetrics => {
      const portrait = orient === 'portrait';
      const w = (
        portrait
          ? getConfig('portraitCanvasWidth')
          : getConfig('baseCanvasWidth')
      ) as number;
      const h = (
        portrait
          ? getConfig('portraitCanvasHeight')
          : getConfig('baseCanvasHeight')
      ) as number;
      return computeBoardMetrics(
        tiles,
        w,
        h,
        getConfig('tileAspectRatio'),
        getConfig('layerOffsetXRatio'),
        getConfig('layerOffsetYRatio'),
        portrait
          ? getConfig('portraitBoardPaddingX')
          : getConfig('boardPaddingX'),
        portrait
          ? getConfig('portraitBoardPaddingTop')
          : getConfig('boardPaddingTop'),
        portrait
          ? getConfig('portraitBoardPaddingBottom')
          : getConfig('boardPaddingBottom'),
        portrait ? getConfig('portraitMaxTileH') : 172,
      );
    },
    [],
  );

  if (!stepperRef.current) {
    stepperRef.current = createFixedStepper(
      getConfig('stepMs'),
      getConfig('maxSubSteps'),
    );
  }

  // Responsive layout helper & active touch-mode tracking (no virtual pad)
  const isMobile = useIsMobile();
  const touchRef = useRef(createTouchState());
  useTouchMode(touchRef);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      assetsReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = Math.min(Math.max(1, initialLevel), TOTAL_STAGES);
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  // Core GameState reported to Playground SDK
  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
    timer: getConfig('baseStageTimeSec'),
  });
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  // Player Preferences & Learning Controls
  const [learningMode, setLearningMode] =
    useState<LearningMode>('hanzi-english');
  const learningModeRef = useRef<LearningMode>(learningMode);
  learningModeRef.current = learningMode;

  const [relaxedMode, setRelaxedMode] = useState<boolean>(
    getConfig('relaxedModeDefault'),
  );
  const relaxedModeRef = useRef<boolean>(relaxedMode);
  relaxedModeRef.current = relaxedMode;

  const [showPinyin, setShowPinyin] = useState<boolean>(
    getConfig('showPinyinDefault'),
  );
  const showPinyinRef = useRef<boolean>(showPinyin);
  showPinyinRef.current = showPinyin;

  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const voiceEnabledRef = useRef<boolean>(voiceEnabled);
  voiceEnabledRef.current = voiceEnabled;

  // Shared Menu / Overlay & Audio States (strictly decoupled from gameState.status)
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const isGameMenuOpenRef = useRef(isGameMenuOpen);
  isGameMenuOpenRef.current = isGameMenuOpen;

  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const isHowToPlayOpenRef = useRef(isHowToPlayOpen);
  isHowToPlayOpenRef.current = isHowToPlayOpen;

  const [isGlossaryOpen, setIsGlossaryOpen] = useState(false);
  const isGlossaryOpenRef = useRef(isGlossaryOpen);
  isGlossaryOpenRef.current = isGlossaryOpen;

  const [glossaryHideHanzi, setGlossaryHideHanzi] = useState(false);
  const [glossaryHideMeaning, setGlossaryHideMeaning] = useState(false);
  const [revealedGlossaryIds, setRevealedGlossaryIds] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    setRevealedGlossaryIds({});
  }, [glossaryHideHanzi, glossaryHideMeaning, showPinyin, isGlossaryOpen]);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const isImportModalOpenRef = useRef(isImportModalOpen);
  isImportModalOpenRef.current = isImportModalOpen;

  const [customDecks, setCustomDecks] = useState<CustomDeck[]>(() =>
    loadCustomDecks(),
  );
  const customDecksRef = useRef<CustomDeck[]>(customDecks);
  customDecksRef.current = customDecks;

  const [mergedVocab, setMergedVocab] = useState<VocabItem[]>(() =>
    loadMergedVocab(),
  );
  const mergedVocabRef = useRef<VocabItem[]>(mergedVocab);
  mergedVocabRef.current = mergedVocab;

  const [activeCustomDeckId, setActiveCustomDeckId] = useState<string | null>(
    null,
  );
  const activeCustomDeckIdRef = useRef<string | null>(activeCustomDeckId);
  activeCustomDeckIdRef.current = activeCustomDeckId;

  const [importDeckName, setImportDeckName] = useState('');
  const [importResult, setImportResult] = useState<ParseImportResult | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mergeJsonInputRef = useRef<HTMLInputElement>(null);

  const [mergeStatus, setMergeStatus] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const [glossaryScope, setGlossaryScope] = useState<
    'board' | 'deck' | 'imported'
  >('board');
  const [glossaryDeckStage, setGlossaryDeckStage] = useState<
    number | 'custom'
  >(startLevel);
  const [mergeTargetStage, setMergeTargetStage] = useState<StageDeckNumber>(
    startLevel as StageDeckNumber,
  );

  const [sfxMuted, setSfxMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);

  // Opt-in Outcome Assist (OFF by default, shown on every device in Game Menu)
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;

  // Live HUD & Recap UI State
  const [chosenStartStage, setChosenStartStage] = useState<number>(startLevel);
  const [availablePairsCount, setAvailablePairsCount] = useState<number>(0);
  const [remainingPairsCount, setRemainingPairsCount] = useState<number>(0);
  const [hintsLeft, setHintsLeft] = useState<number>(
    getConfig('startingHints'),
  );
  const [comboDisplay, setComboDisplay] = useState<number>(0);
  const [matchBanner, setMatchBanner] = useState<MatchBannerState | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [stageMatchedWords, setStageMatchedWords] = useState<VocabItem[]>([]);
  const [stageGlossaryWords, setStageGlossaryWords] = useState<VocabItem[]>([]);
  const [lastStageBonus, setLastStageBonus] = useState<number>(0);
  const [localProgress, setLocalProgress] = useState<LocalProgress>(() =>
    loadLocalProgress(),
  );
  const localProgressRef = useRef<LocalProgress>(localProgress);
  localProgressRef.current = localProgress;

  const matchBannerTimeoutRef = useRef<number | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  // Set initial SFX volume, PWA/Android mobile shell, orientation listener, & zh-CN speech voice loader
  useEffect(() => {
    gameAudio.setVolume(getConfig('defaultSfxVolume'));
    initPwaAndMobileShell();
    const cleanupSpeech = initMandarinSpeech();

    const handleViewportChange = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    handleViewportChange();
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('orientationchange', handleViewportChange);

    return () => {
      cleanupSpeech();
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('orientationchange', handleViewportChange);
    };
  }, []);

  // Sync Playground resume level tracking
  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  // Win / Lose / Stage Complete stingers tied to gameState.status
  useEffect(() => {
    if (gameState.status === 'GAME_OVER') {
      gameAudio.playDefeatMotif();
    } else if (gameState.status === 'LEVEL_COMPLETE') {
      gameAudio.playLevelUpStinger();
    } else if (gameState.status === 'VICTORY') {
      gameAudio.playVictoryFanfare();
    }
  }, [gameState.status]);

  // Android TV / Host back-key handshake
  useEffect(() => {
    const canHandleBackKey =
      gameState.status !== 'START' ||
      isHowToPlayOpen ||
      isGlossaryOpen ||
      isImportModalOpen;
    (window as CustomWindow).canHandleBackKey = canHandleBackKey;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: canHandleBackKey,
        },
        '*',
      );
    }
  }, [gameState.status, isHowToPlayOpen, isGlossaryOpen, isImportModalOpen]);

  // Clean up banner/toast timers on unmount
  useEffect(() => {
    return () => {
      if (matchBannerTimeoutRef.current) {
        window.clearTimeout(matchBannerTimeoutRef.current);
      }
      if (toastTimeoutRef.current) {
        window.clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  const inputRef = useInput(canvasRef, true, {
    width: canvasWidth,
    height: canvasHeight,
  });

  // High-frequency 60 FPS board simulation ref
  const simRef = useRef<SimulationRefs>({
    tiles: [],
    metrics: computeMetricsForOrientation([], orientation),
    freeIdSet: new Set<string>(),
    selectedId: null,
    hoveredId: null,
    focusedId: null,
    hintPairIds: null,
    hintHighlightTimer: 0,
    particles: [],
    arcs: [],
    clearingTiles: [],
    popups: [],
    timeSec: 0,
    stageElapsedSec: 0,
    stageTimerSec: getConfig('baseStageTimeSec'),
    lastDisplayedSec: getConfig('baseStageTimeSec'),
    comboCount: 0,
    comboTimer: 0,
    prevNavDir: {left: false, right: false, up: false, down: false},
    prevConfirm: false,
  });

  // --- Helpers for HUD toasts, banners & particles ---

  const showToast = useCallback((msg: string, durationMs = 2400) => {
    setToastMessage(msg);
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimeoutRef.current = null;
    }, durationMs);
  }, []);

  const showMatchReinforcement = useCallback(
    (vocab: VocabItem, points: number, combo: number) => {
      setMatchBanner({vocab, points, combo, id: Date.now()});
      if (matchBannerTimeoutRef.current) {
        window.clearTimeout(matchBannerTimeoutRef.current);
      }
      matchBannerTimeoutRef.current = window.setTimeout(() => {
        setMatchBanner(null);
        matchBannerTimeoutRef.current = null;
      }, 2800);
    },
    [],
  );

  const spawnMatchBurst = useCallback(
    (x: number, y: number, toneColor: string, count = 14) => {
      const palette = [
        toneColor,
        THEME.goldGlow,
        THEME.jadeGlow,
        THEME.coralError,
        '#FBE3A1',
      ];
      for (let i = 0; i < count; i++) {
        const angle =
          (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const speed = 75 + Math.random() * 190;
        simRef.current.particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 45,
          size: 5 + Math.random() * 6,
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 7,
          color: palette[i % palette.length],
          life: 0.55 + Math.random() * 0.35,
          maxLife: 0.9,
          shape: i % 3 === 0 ? 'spark' : 'petal',
        });
      }
    },
    [],
  );

  const spawnCelebrationConfetti = useCallback(() => {
    const colors = [
      THEME.goldGlow,
      THEME.jadeGlow,
      THEME.coralError,
      '#2A67C2',
      '#F4B840',
      '#3EA884',
    ];
    for (let i = 0; i < 72; i++) {
      simRef.current.particles.push({
        x: Math.random() * canvasWidth,
        y: -20 - Math.random() * 240,
        vx: (Math.random() - 0.5) * 140,
        vy: 140 + Math.random() * 220,
        size: 7 + Math.random() * 7,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 9,
        color: colors[i % colors.length],
        life: 2.2 + Math.random() * 1.4,
        maxLife: 3.6,
        shape: 'confetti',
      });
    }
  }, [canvasWidth]);

  const recomputeBoardAvailability = useCallback((tiles: BoardTile[]) => {
    const free = getFreeTiles(tiles);
    const freeIds = new Set(free.map((t) => t.id));
    simRef.current.freeIdSet = freeIds;
    const availPairs = getAvailablePairs(tiles, learningModeRef.current);
    const activeCount = tiles.reduce((acc, t) => acc + (t.removed ? 0 : 1), 0);
    setAvailablePairsCount(availPairs.length);
    setRemainingPairsCount(Math.ceil(activeCount / 2));

    if (activeCount > 0 && availPairs.length === 0) {
      showToast('No free pairs left — Tap Shuffle (R)!', 3800);
    }
    return {free, availPairs, activeCount};
  }, [showToast]);

  const computeStageDuration = useCallback((stage: number) => {
    const base = getConfig('baseStageTimeSec');
    const inc = getConfig('stageTimeIncrementSec');
    const raw = base + (stage - 1) * inc;
    if (assistOnRef.current) {
      return Math.round(raw * (1 + getConfig('assistTimeBonusPct') / 100));
    }
    return raw;
  }, []);

  // --- Centralized Start / Reset Run Lifecycle ---

  const startRun = useCallback(
    (
      level: number,
      score: number,
      overrideMode?: LearningMode,
      overrideRelaxed?: boolean,
      overrideCustomDeck?: CustomDeck | null,
    ) => {
      const clampedStage = Math.max(1, Math.min(TOTAL_STAGES, level));
      const mode = overrideMode ?? learningModeRef.current;
      const isRelaxed = overrideRelaxed ?? relaxedModeRef.current;
      learningModeRef.current = mode;
      relaxedModeRef.current = isRelaxed;

      const resolvedCustomDeck =
        overrideCustomDeck !== undefined
          ? overrideCustomDeck
          : activeCustomDeckIdRef.current
            ? (customDecksRef.current.find(
                (d) => d.id === activeCustomDeckIdRef.current,
              ) ?? null)
            : null;

      if (overrideCustomDeck !== undefined) {
        const nextId = resolvedCustomDeck ? resolvedCustomDeck.id : null;
        activeCustomDeckIdRef.current = nextId;
        setActiveCustomDeckId(nextId);
      }

      const deck = getDeckForStage(clampedStage, mergedVocabRef.current);
      const sourceWords = resolvedCustomDeck
        ? resolvedCustomDeck.words
        : deck.words;

      const activeOrientation = orientationRef.current;
      const tiles = generateSolvableBoard(clampedStage, sourceWords, mode, {
        masteredIds: localProgressRef.current.masteredIds,
        isCustomDeck: Boolean(resolvedCustomDeck),
        maxCustomPairs: 24,
        orientation: activeOrientation,
      });

      const metrics = computeMetricsForOrientation(tiles, activeOrientation);

      // Extract unique active-board vocabulary for Study Glossary
      const uniqueVocabMap = new Map<string, VocabItem>();
      for (const t of tiles) {
        if (!uniqueVocabMap.has(t.vocab.id)) {
          uniqueVocabMap.set(t.vocab.id, t.vocab);
        }
      }
      setStageGlossaryWords(Array.from(uniqueVocabMap.values()));
      setGlossaryScope('board');
      setStageMatchedWords([]);
      setLastStageBonus(0);

      const effectiveDurationStage = resolvedCustomDeck
        ? Math.max(
            1,
            Math.min(TOTAL_STAGES, Math.ceil(uniqueVocabMap.size / 6)),
          )
        : clampedStage;
      const stageTime = computeStageDuration(effectiveDurationStage);
      const sim = simRef.current;
      sim.tiles = tiles;
      sim.metrics = metrics;
      sim.selectedId = null;
      sim.hoveredId = null;
      sim.focusedId = null;
      sim.hintPairIds = null;
      sim.hintHighlightTimer = 0;
      sim.particles = [];
      sim.arcs = [];
      sim.clearingTiles = [];
      sim.popups = [];
      sim.stageElapsedSec = 0;
      sim.stageTimerSec = stageTime;
      sim.lastDisplayedSec = stageTime;
      sim.comboCount = 0;
      sim.comboTimer = 0;

      const baseHints = Math.max(
        1,
        Math.min(getConfig('startingHints'), deck.defaultHints + 1),
      );
      setHintsLeft(assistOnRef.current ? baseHints + 1 : baseHints);
      setComboDisplay(0);
      setMatchBanner(null);
      setToastMessage(null);
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setIsGlossaryOpen(false);
      setIsImportModalOpen(false);
      if (!resolvedCustomDeck) {
        setChosenStartStage(clampedStage);
      }

      recomputeBoardAvailability(tiles);

      if (resolvedCustomDeck) {
        if (
          (mode === 'hanzi-vietnamese' || mode === 'pinyin-vietnamese') &&
          resolvedCustomDeck.missingVietnameseCount > 0
        ) {
          showToast(
            'Some custom words lack Vietnamese — using English/Pinyin fallback',
            3400,
          );
        } else if (
          mode === 'hanzi-english' &&
          resolvedCustomDeck.missingEnglishCount > 0
        ) {
          showToast(
            'Some custom words lack English — using fallback labels',
            3400,
          );
        }
      }

      levelStartScoreRef.current = score;
      prevLevelRef.current = clampedStage;
      runWonRef.current = false;

      setGameState({
        status: 'PLAYING',
        level: clampedStage,
        score,
        timer: isRelaxed ? undefined : stageTime,
      });

      unlockMandarinSpeech();
      gameAudio.playConfirmSelect();
      if (sdk) {
        sdk.startGame();
      }
    },
    [
      computeMetricsForOrientation,
      computeStageDuration,
      recomputeBoardAvailability,
      sdk,
      showToast,
    ],
  );

  // START, TRY AGAIN, and onAutoStart handler (strict Playground save/resume contract)
  const initGame = useCallback(() => {
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(1, 0);
    }
  }, [startRun, persistenceEnabled]);

  // PLAY AGAIN after VICTORY: always fresh run from Stage 1 (built-in HSK 1)
  const resetGame = useCallback(() => {
    startRun(1, 0, undefined, undefined, null);
  }, [startRun]);

  // Start from the user's chosen HSK level or selected Custom Deck on the Start Menu
  const handleStartChosenStage = useCallback(() => {
    const selectedCustom = activeCustomDeckIdRef.current
      ? (customDecksRef.current.find(
          (d) => d.id === activeCustomDeckIdRef.current,
        ) ?? null)
      : null;
    if (selectedCustom) {
      startRun(
        1,
        0,
        learningModeRef.current,
        relaxedModeRef.current,
        selectedCustom,
      );
      return;
    }
    if (
      persistenceEnabled &&
      !runWonRef.current &&
      chosenStartStage === gameStateRef.current.level
    ) {
      initGame();
    } else {
      startRun(chosenStartStage, 0, undefined, undefined, null);
    }
  }, [chosenStartStage, initGame, persistenceEnabled, startRun]);

  // Switch learning mode from top navigation bar or home screen
  const handleSwitchMode = useCallback(
    (nextMode: LearningMode) => {
      if (nextMode === learningModeRef.current) return;
      setLearningMode(nextMode);
      learningModeRef.current = nextMode;
      if (gameStateRef.current.status === 'PLAYING') {
        startRun(
          gameStateRef.current.level,
          levelStartScoreRef.current,
          nextMode,
          relaxedModeRef.current,
        );
      } else {
        gameAudio.playCrispClick();
      }
    },
    [startRun],
  );

  // --- PLAYGROUND SDK SCORE & LIFECYCLE REPORTING ---
  usePlaygroundGameLifecycle(gameState, sdk);

  // Auto-start when ?autoplay is in the URL
  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  // Keep a decorative live background board visible on the START screen matching the chosen deck & mode
  useEffect(() => {
    if (gameState.status !== 'START') return;
    const previewCustom = activeCustomDeckId
      ? (customDecks.find((d) => d.id === activeCustomDeckId) ?? null)
      : null;
    const previewDeck = getDeckForStage(chosenStartStage, mergedVocab);
    const previewWords = previewCustom ? previewCustom.words : previewDeck.words;
    const previewTiles = generateSolvableBoard(
      chosenStartStage,
      previewWords,
      learningMode,
      {
        isCustomDeck: Boolean(previewCustom),
        maxCustomPairs: 24,
        orientation,
      },
    );
    previewTiles.forEach((t) => {
      t.spawnDelay = 0;
      t.spawnProgress = 1;
    });
    simRef.current.tiles = previewTiles;
    simRef.current.metrics = computeMetricsForOrientation(
      previewTiles,
      orientation,
    );
    const free = getFreeTiles(previewTiles);
    simRef.current.freeIdSet = new Set(free.map((t) => t.id));
  }, [
    computeMetricsForOrientation,
    orientation,
    chosenStartStage,
    learningMode,
    gameState.status,
    activeCustomDeckId,
    customDecks,
    mergedVocab,
  ]);

  // Smoothly adapt active playfield formation if the user rotates mobile orientation mid-game
  const prevBoardOrientationRef = useRef<BoardOrientation>(orientation);
  useEffect(() => {
    if (prevBoardOrientationRef.current === orientation) return;
    prevBoardOrientationRef.current = orientation;
    if (gameStateRef.current.status !== 'PLAYING') return;
    const sim = simRef.current;
    if (!sim.tiles.length) return;

    const relayed = relayoutTilesForOrientation(
      sim.tiles,
      learningModeRef.current,
      gameStateRef.current.level,
      Boolean(activeCustomDeckIdRef.current),
      orientation,
    );
    sim.tiles = relayed;
    sim.selectedId = null;
    sim.hoveredId = null;
    sim.focusedId = null;
    sim.hintPairIds = null;
    sim.hintHighlightTimer = 0;
    const activeOnly = relayed.filter((t) => !t.removed);
    sim.metrics = computeMetricsForOrientation(
      activeOnly.length > 0 ? activeOnly : relayed,
      orientation,
    );
    recomputeBoardAvailability(relayed);
  }, [computeMetricsForOrientation, orientation, recomputeBoardAvailability]);

  // --- Player Actions: Select Tile, Hint, Shuffle ---

  const persistProgressOnMatch = useCallback(
    (vocabId: string, newScore: number) => {
      setLocalProgress((prev) => {
        const hasWord = prev.masteredIds.includes(vocabId);
        const masteredIds = hasWord
          ? prev.masteredIds
          : [...prev.masteredIds, vocabId];
        const highScore = Math.max(prev.highScore, newScore);
        if (hasWord && highScore === prev.highScore) return prev;
        const next: LocalProgress = {...prev, masteredIds, highScore};
        saveLocalProgress(next);
        return next;
      });
    },
    [],
  );

  const persistStageClear = useCallback(
    (stage: number, elapsedSec: number, finalScore: number) => {
      setLocalProgress((prev) => {
        const prevBest = prev.bestTimes[stage];
        const bestTimes = {
          ...prev.bestTimes,
          [stage]:
            prevBest === undefined
              ? Math.round(elapsedSec)
              : Math.min(prevBest, Math.round(elapsedSec)),
        };
        const highestUnlockedStage = Math.min(
          TOTAL_STAGES,
          Math.max(prev.highestUnlockedStage, stage + 1),
        );
        const highScore = Math.max(prev.highScore, finalScore);
        const next: LocalProgress = {
          ...prev,
          bestTimes,
          highestUnlockedStage,
          highScore,
        };
        saveLocalProgress(next);
        return next;
      });
    },
    [],
  );

  const handleTileSelect = useCallback(
    (tile: BoardTile) => {
      if (
        gameStateRef.current.status !== 'PLAYING' ||
        isGameMenuOpenRef.current ||
        isHowToPlayOpenRef.current ||
        isGlossaryOpenRef.current ||
        isImportModalOpenRef.current
      ) {
        return;
      }

      const sim = simRef.current;
      if (tile.removed) return;

      // Locked / covered tile feedback
      if (!sim.freeIdSet.has(tile.id)) {
        tile.shakeTimer = 0.2;
        gameAudio.playCrispClick();
        return;
      }

      // Speak Mandarin synchronously on ANY open (free) tile tap regardless of tile face
      speakMandarinLocal(tile.vocab.hanzi, voiceEnabledRef.current);

      // Clicking the already selected tile deselects it
      if (sim.selectedId === tile.id) {
        sim.selectedId = null;
        gameAudio.playCrispClick();
        return;
      }

      // First tile selected
      if (!sim.selectedId) {
        sim.selectedId = tile.id;
        gameAudio.playFootstepWood();
        playMandarinToneChime(tile.vocab.tone);
        return;
      }

      const firstTile = sim.tiles.find(
        (t) => !t.removed && t.id === sim.selectedId,
      );
      if (!firstTile) {
        sim.selectedId = tile.id;
        gameAudio.playFootstepWood();
        return;
      }

      // Check pair validity
      if (tilesFormValidPair(firstTile, tile, learningModeRef.current)) {
        const rectA = getTileScreenRect(firstTile, sim.metrics);
        const rectB = getTileScreenRect(tile, sim.metrics);
        const toneColor = THEME.tones[tile.vocab.tone].color;

        firstTile.removed = true;
        tile.removed = true;
        sim.selectedId = null;
        sim.hintPairIds = null;
        sim.hintHighlightTimer = 0;

        // Combo & Score calculation
        const comboWindow = getConfig('comboWindowSec');
        const maxMult = getConfig('maxComboMultiplier');
        if (sim.comboTimer > 0) {
          sim.comboCount = Math.min(maxMult, sim.comboCount + 1);
        } else {
          sim.comboCount = 1;
        }
        sim.comboTimer = comboWindow;
        setComboDisplay(sim.comboCount);

        const basePts = getConfig('baseMatchPoints');
        const isPinyinPrimaryMode =
          learningModeRef.current === 'hanzi-pinyin' ||
          learningModeRef.current === 'pinyin-vietnamese';
        const noPinyinMult =
          !showPinyinRef.current && !isPinyinPrimaryMode
            ? 1 + getConfig('noPinyinBonusPct') / 100
            : 1;
        const pointsEarned = Math.round(
          basePts * sim.comboCount * noPinyinMult,
        );

        // VFX: luminous arc, clearing pop tiles, petals, floating score popup
        sim.arcs.push({
          x1: rectA.cx,
          y1: rectA.cy,
          x2: rectB.cx,
          y2: rectB.cy,
          color: toneColor,
          life: 0.42,
          maxLife: 0.42,
        });
        const getClearingLabel = (t: BoardTile): string => {
          if (t.face === 'english')
            return (
              t.vocab.english ||
              t.vocab.vietnamese ||
              t.vocab.pinyin ||
              t.vocab.hanzi
            );
          if (t.face === 'vietnamese')
            return (
              t.vocab.vietnamese ||
              t.vocab.english ||
              t.vocab.pinyin ||
              t.vocab.hanzi
            );
          if (t.face === 'pinyin') return t.vocab.pinyin || t.vocab.hanzi;
          return t.vocab.hanzi;
        };
        sim.clearingTiles.push(
          {
            x: rectA.x,
            y: rectA.y,
            w: rectA.w,
            h: rectA.h,
            face: firstTile.face,
            label: getClearingLabel(firstTile),
            toneColor,
            life: 0.28,
            maxLife: 0.28,
          },
          {
            x: rectB.x,
            y: rectB.y,
            w: rectB.w,
            h: rectB.h,
            face: tile.face,
            label: getClearingLabel(tile),
            toneColor,
            life: 0.28,
            maxLife: 0.28,
          },
        );
        spawnMatchBurst(rectA.cx, rectA.cy, toneColor, 14);
        spawnMatchBurst(rectB.cx, rectB.cy, toneColor, 14);

        const midX = (rectA.cx + rectB.cx) / 2;
        const midY = (rectA.cy + rectB.cy) / 2 - 12;
        sim.popups.push({
          x: midX,
          y: midY,
          text: `+${pointsEarned}`,
          subText:
            sim.comboCount > 1
              ? `${sim.comboCount}x Streak · ${tile.vocab.hanzi}`
              : `${tile.vocab.hanzi} ${tile.vocab.pinyin}`,
          color: sim.comboCount >= 3 ? THEME.goldGlow : THEME.jadeGlow,
          life: 0.95,
          maxLife: 0.95,
        });

        // Audio + Reinforcement Pill (Mandarin TTS already triggered synchronously on open tile tap)
        playMatchComboChord(sim.comboCount);
        gameAudio.playCoinPickup();
        showMatchReinforcement(tile.vocab, pointsEarned, sim.comboCount);

        // Track mastered vocabulary
        setStageMatchedWords((prev) =>
          prev.some((w) => w.id === tile.vocab.id)
            ? prev
            : [...prev, tile.vocab],
        );

        const {activeCount} = recomputeBoardAvailability(sim.tiles);

        // Update Score & Check Stage Complete / Victory
        const currentStage = gameStateRef.current.level;
        const baseNewScore = gameStateRef.current.score + pointsEarned;
        persistProgressOnMatch(tile.vocab.id, baseNewScore);

        if (activeCount === 0) {
          // Stage Cleared!
          const timeBonus = relaxedModeRef.current
            ? 250
            : Math.round(Math.max(0, sim.stageTimerSec) * 5);
          const finalScore = baseNewScore + timeBonus;
          setLastStageBonus(timeBonus);
          spawnCelebrationConfetti();
          persistStageClear(currentStage, sim.stageElapsedSec, finalScore);

          // Final stage (or Custom Deck completion) sets VICTORY directly (never LEVEL_COMPLETE first!)
          const isCustomRun = Boolean(activeCustomDeckIdRef.current);
          const nextStatus =
            isCustomRun || currentStage >= TOTAL_STAGES
              ? 'VICTORY'
              : 'LEVEL_COMPLETE';
          setGameState((prev) => ({
            ...prev,
            score: finalScore,
            status: nextStatus,
          }));
        } else {
          setGameState((prev) => ({
            ...prev,
            score: baseNewScore,
          }));
        }
      } else {
        // Mismatch: coral wobble + buzz + reset streak
        firstTile.shakeTimer = 0.35;
        tile.shakeTimer = 0.35;
        sim.selectedId = null;
        sim.comboCount = 0;
        sim.comboTimer = 0;
        setComboDisplay(0);
        gameAudio.playErrorBuzz();
      }
    },
    [
      persistProgressOnMatch,
      persistStageClear,
      recomputeBoardAvailability,
      showMatchReinforcement,
      spawnCelebrationConfetti,
      spawnMatchBurst,
    ],
  );

  const handleUseHint = useCallback(() => {
    if (
      gameStateRef.current.status !== 'PLAYING' ||
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current ||
      isGlossaryOpenRef.current ||
      isImportModalOpenRef.current
    ) {
      return;
    }
    const sim = simRef.current;
    const pairs = getAvailablePairs(sim.tiles, learningModeRef.current);
    if (pairs.length === 0) {
      showToast('No free pairs left — Tap Shuffle!', 2600);
      gameAudio.playErrorBuzz();
      return;
    }
    if (!relaxedModeRef.current && hintsLeft <= 0) {
      showToast('No hints left on this stage', 2000);
      gameAudio.playErrorBuzz();
      return;
    }

    const [tA, tB] = pairs[0];
    sim.hintPairIds = [tA.id, tB.id];
    sim.hintHighlightTimer = 4.5;
    sim.focusedId = tA.id;

    if (!relaxedModeRef.current) {
      setHintsLeft((h) => Math.max(0, h - 1));
    }

    gameAudio.playPowerupChime();
    playMandarinToneChime(tA.vocab.tone);
    speakMandarinLocal(tA.vocab.hanzi, voiceEnabledRef.current);
    const hintMeaning = getVocabMeaning(tA.vocab, learningModeRef.current);
    showToast(
      `Hint: ${tA.vocab.hanzi}${tA.vocab.pinyin ? ` (${tA.vocab.pinyin})` : ''} — ${hintMeaning}`,
      3000,
    );
  }, [hintsLeft, showToast]);

  const handleShuffleBoard = useCallback(() => {
    if (
      gameStateRef.current.status !== 'PLAYING' ||
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current ||
      isGlossaryOpenRef.current ||
      isImportModalOpenRef.current
    ) {
      return;
    }
    const sim = simRef.current;
    const activeCount = sim.tiles.reduce(
      (acc, t) => acc + (t.removed ? 0 : 1),
      0,
    );
    if (activeCount < 2) return;

    const activeOrientation = orientationRef.current;
    const reshuffled = reshuffleRemainingTiles(
      sim.tiles,
      learningModeRef.current,
      activeOrientation,
    );
    sim.tiles = reshuffled;
    sim.selectedId = null;
    sim.hintPairIds = null;
    sim.hintHighlightTimer = 0;
    sim.focusedId = null;
    sim.metrics = computeMetricsForOrientation(
      reshuffled.filter((t) => !t.removed),
      activeOrientation,
    );
    recomputeBoardAvailability(reshuffled);
    gameAudio.playPowerupChime();
    showToast('Board reshuffled — guaranteed solvable!', 2000);
  }, [computeMetricsForOrientation, recomputeBoardAvailability, showToast]);

  // --- Direct Canvas Pointer Click/Tap & Hover Handling ---

  const mapPointerToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        x: ((clientX - rect.left) / rect.width) * canvasWidth,
        y: ((clientY - rect.top) / rect.height) * canvasHeight,
      };
    },
    [canvasWidth, canvasHeight],
  );

  const handleCanvasPointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      gameAudio.resume();
      if (
        gameStateRef.current.status !== 'PLAYING' ||
        isGameMenuOpenRef.current ||
        isHowToPlayOpenRef.current ||
        isGlossaryOpenRef.current ||
        isImportModalOpenRef.current
      ) {
        return;
      }
      const pt = mapPointerToCanvas(e.clientX, e.clientY);
      if (!pt) return;
      const sim = simRef.current;
      const isTouchPointer =
        e.pointerType === 'touch' || e.pointerType === 'pen';
      const forgiveness = isTouchPointer
        ? orientationRef.current === 'portrait'
          ? getConfig('portraitTouchTapForgivenessPx')
          : getConfig('touchTapForgivenessPx')
        : 0;
      const hit = hitTestTile(
        pt.x,
        pt.y,
        sim.tiles,
        sim.metrics,
        sim.freeIdSet,
        forgiveness,
      );
      if (hit) {
        sim.focusedId = null;
        handleTileSelect(hit);
      } else if (sim.selectedId) {
        sim.selectedId = null;
        gameAudio.playCrispClick();
      }
    },
    [handleTileSelect, mapPointerToCanvas],
  );

  const handleCanvasPointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (
        e.pointerType === 'touch' ||
        gameStateRef.current.status !== 'PLAYING' ||
        isGameMenuOpenRef.current ||
        isHowToPlayOpenRef.current ||
        isGlossaryOpenRef.current ||
        isImportModalOpenRef.current
      ) {
        return;
      }
      const pt = mapPointerToCanvas(e.clientX, e.clientY);
      if (!pt) return;
      const sim = simRef.current;
      const hit = hitTestTile(
        pt.x,
        pt.y,
        sim.tiles,
        sim.metrics,
        sim.freeIdSet,
        0,
      );
      const nextHover = hit && sim.freeIdSet.has(hit.id) ? hit.id : null;
      if (nextHover && nextHover !== sim.hoveredId) {
        gameAudio.playHoverMicroTone();
      }
      sim.hoveredId = nextHover;
    },
    [mapPointerToCanvas],
  );

  const handleCanvasPointerLeave = useCallback(() => {
    simRef.current.hoveredId = null;
  }, []);

  // --- Keyboard Shortcuts (H = Hint, R = Shuffle, P = Pause Menu) ---

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameStateRef.current.status !== 'PLAYING') return;
      const key = e.key.toLowerCase();
      if (key === 'p') {
        e.preventDefault();
        if (isHowToPlayOpenRef.current) {
          setIsHowToPlayOpen(false);
        } else if (isGlossaryOpenRef.current) {
          setIsGlossaryOpen(false);
        } else {
          setIsGameMenuOpen((open) => !open);
        }
        return;
      }
      if (
        isGameMenuOpenRef.current ||
        isHowToPlayOpenRef.current ||
        isGlossaryOpenRef.current
      ) {
        return;
      }
      if (key === 'h') {
        e.preventDefault();
        handleUseHint();
      } else if (key === 'r') {
        e.preventDefault();
        handleShuffleBoard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleShuffleBoard, handleUseHint]);

  // --- 60 FPS Simulation Update & Canvas Draw ---

  const update = (dt: number) => {
    const sim = simRef.current;
    sim.timeSec += dt;

    const status = gameStateRef.current.status;
    const isOverlayPaused =
      isGameMenuOpenRef.current ||
      isHowToPlayOpenRef.current ||
      isGlossaryOpenRef.current ||
      isImportModalOpenRef.current;

    // Update particles & VFX even on level complete/victory for smooth confetti
    for (let i = sim.particles.length - 1; i >= 0; i--) {
      const p = sim.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        sim.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += (p.shape === 'confetti' ? 140 : 280) * dt;
      p.vx *= 0.99;
      p.rotation += p.vRot * dt;
    }

    for (let i = sim.arcs.length - 1; i >= 0; i--) {
      sim.arcs[i].life -= dt;
      if (sim.arcs[i].life <= 0) sim.arcs.splice(i, 1);
    }

    for (let i = sim.clearingTiles.length - 1; i >= 0; i--) {
      sim.clearingTiles[i].life -= dt;
      if (sim.clearingTiles[i].life <= 0) sim.clearingTiles.splice(i, 1);
    }

    for (let i = sim.popups.length - 1; i >= 0; i--) {
      const pop = sim.popups[i];
      pop.life -= dt;
      pop.y -= 36 * dt;
      if (pop.life <= 0) sim.popups.splice(i, 1);
    }

    if (status !== 'PLAYING' || isOverlayPaused) return;

    // Smooth tile elevation, spawn deal animation & mismatch wobble decay
    const hoverLift = getConfig('hoverLiftPx');
    const selectLift = getConfig('selectLiftPx');
    for (let i = 0; i < sim.tiles.length; i++) {
      const t = sim.tiles[i];
      if (t.removed) continue;

      if (t.spawnProgress < 1) {
        if (t.spawnDelay > 0) {
          t.spawnDelay = Math.max(0, t.spawnDelay - dt);
        } else {
          t.spawnProgress = Math.min(1, t.spawnProgress + dt * 4.2);
        }
      }

      if (t.shakeTimer > 0) {
        t.shakeTimer = Math.max(0, t.shakeTimer - dt);
      }

      const isFree = sim.freeIdSet.has(t.id);
      const targetLift =
        sim.selectedId === t.id
          ? selectLift
          : (sim.hoveredId === t.id || sim.focusedId === t.id) && isFree
            ? hoverLift
            : 0;
      t.lift += (targetLift - t.lift) * Math.min(1, dt * 16);
    }

    // Hint pulse timer
    if (sim.hintHighlightTimer > 0) {
      sim.hintHighlightTimer = Math.max(0, sim.hintHighlightTimer - dt);
      if (sim.hintHighlightTimer === 0) {
        sim.hintPairIds = null;
      }
    }

    // Combo streak decay
    if (sim.comboTimer > 0) {
      sim.comboTimer = Math.max(0, sim.comboTimer - dt);
      if (sim.comboTimer === 0 && sim.comboCount > 0) {
        sim.comboCount = 0;
        setComboDisplay(0);
      }
    }

    // Stage Timer (Timed mode only)
    sim.stageElapsedSec += dt;
    if (!relaxedModeRef.current) {
      sim.stageTimerSec = Math.max(0, sim.stageTimerSec - dt);
      const dispSec = Math.ceil(sim.stageTimerSec);
      if (dispSec !== sim.lastDisplayedSec) {
        sim.lastDisplayedSec = dispSec;
        setGameState((prev) =>
          prev.status === 'PLAYING' ? {...prev, timer: dispSec} : prev,
        );
      }
      if (sim.stageTimerSec <= 0) {
        setGameState((prev) =>
          prev.status === 'PLAYING'
            ? {...prev, timer: 0, status: 'GAME_OVER'}
            : prev,
        );
        return;
      }
    }

    // Keyboard / Gamepad D-Pad Navigation across Free Tiles (edge-triggered)
    const actions = inputRef.current.actions;
    const dirs: Array<'left' | 'right' | 'up' | 'down'> = [
      'left',
      'right',
      'up',
      'down',
    ];
    for (const dir of dirs) {
      const pressed = actions[dir];
      if (pressed && !sim.prevNavDir[dir]) {
        const freeTiles = getFreeTiles(sim.tiles);
        const nextTile = findNextFreeTileInDirection(
          sim.focusedId ?? sim.selectedId,
          dir,
          freeTiles,
          sim.metrics,
        );
        if (nextTile && nextTile.id !== sim.focusedId) {
          sim.focusedId = nextTile.id;
          gameAudio.playHoverMicroTone();
        }
      }
      sim.prevNavDir[dir] = pressed;
    }

    const confirmPressed = actions.confirm;
    if (confirmPressed && !sim.prevConfirm && sim.focusedId) {
      const target = sim.tiles.find(
        (t) => !t.removed && t.id === sim.focusedId,
      );
      if (target) {
        handleTileSelect(target);
      }
    }
    sim.prevConfirm = confirmPressed;
  };

  const draw = (ctx: CanvasRenderingContext2D) => {
    prepareCanvas(ctx, canvasWidth, canvasHeight);
    const sim = simRef.current;
    const selectedTile =
      assistOnRef.current && sim.selectedId
        ? sim.tiles.find((t) => !t.removed && t.id === sim.selectedId) ?? null
        : null;
    drawBoardScene(ctx, canvasWidth, canvasHeight, {
      tiles: sim.tiles,
      metrics: sim.metrics,
      freeIdSet: sim.freeIdSet,
      selectedId: sim.selectedId,
      hoveredId: sim.hoveredId,
      focusedId: sim.focusedId,
      hintPairIds: sim.hintPairIds,
      showPinyin: showPinyinRef.current,
      learningMode: learningModeRef.current,
      assistToneHint: selectedTile ? selectedTile.vocab.tone : null,
      timeSec: sim.timeSec,
      particles: sim.particles,
      arcs: sim.arcs,
      clearingTiles: sim.clearingTiles,
      popups: sim.popups,
    });
  };

  // --- Ref-Cached Main Loop (Stable Dependencies) ---
  const updateRef = useRef(update);
  const drawRef = useRef(draw);
  updateRef.current = update;
  drawRef.current = draw;

  useEffect(() => {
    let raf = 0;
    const loop = (time: number) => {
      // --- GLOBAL PAUSE / ESCAPE LOGIC ---
      if (inputRef.current) {
        const cancelPressed = inputRef.current.actions.cancel;
        if (cancelPressed && !lastCancelRef.current) {
          const currentStatus = gameStateRef.current.status;
          if (isImportModalOpenRef.current) {
            setIsImportModalOpen(false);
          } else if (isHowToPlayOpenRef.current) {
            setIsHowToPlayOpen(false);
          } else if (isGlossaryOpenRef.current) {
            setIsGlossaryOpen(false);
          } else if (currentStatus === 'PLAYING') {
            setIsGameMenuOpen((open) => !open);
          } else if (currentStatus === 'START') {
            exitChat({}).catch(() => {});
          } else if (
            ['GAME_OVER', 'VICTORY', 'LEVEL_COMPLETE'].includes(currentStatus)
          ) {
            setGameState((prev) => ({...prev, status: 'START'}));
          }
        }
        lastCancelRef.current = cancelPressed;
      }

      stepperRef.current?.(time, (dt) => updateRef.current(dt));

      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawRef.current(ctx);

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [exitChat, inputRef]);

  // --- Menu Action Callbacks ---

  const handleToggleSfx = () => {
    const newMuted = gameAudio.toggleMute();
    setSfxMuted(newMuted);
  };

  const handleToggleMusic = () => {
    setMusicMuted((m) => !m);
  };

  const handleTogglePinyin = useCallback(() => {
    setShowPinyin((prev) => {
      const next = !prev;
      showPinyinRef.current = next;
      return next;
    });
    gameAudio.playCrispClick();
  }, []);

  const handleQuitToMenu = () => {
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setIsGlossaryOpen(false);
    setIsImportModalOpen(false);
    setGameState((prev) => ({...prev, status: 'START'}));
  };

  const handleTryLevelAgain = () => {
    setIsGameMenuOpen(false);
    setIsHowToPlayOpen(false);
    setIsGlossaryOpen(false);
    setIsImportModalOpen(false);
    startRun(gameStateRef.current.level, levelStartScoreRef.current);
  };

  const handleNextStage = () => {
    const nextStage = Math.min(TOTAL_STAGES, gameStateRef.current.level + 1);
    startRun(nextStage, gameStateRef.current.score, undefined, undefined, null);
  };

  const handleReplayWordAudio = (word: VocabItem) => {
    gameAudio.resume();
    playMandarinToneChime(word.tone);
    speakMandarinLocal(word.hanzi, voiceEnabledRef.current);
  };

  const handleCustomFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input value so re-uploading the same filename still triggers onChange
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = parseCustomVocabText(text, file.name, importDeckName);
      setImportResult(result);
      if (result.ok && result.deck) {
        const importedDeck = result.deck;
        setCustomDecks((prev) => {
          const withoutSameName = prev.filter(
            (d) => d.name.toLowerCase() !== importedDeck.name.toLowerCase(),
          );
          const next = [importedDeck, ...withoutSameName];
          saveCustomDecks(next);
          return next;
        });
        setActiveCustomDeckId(importedDeck.id);
        activeCustomDeckIdRef.current = importedDeck.id;
        setImportDeckName('');
        gameAudio.playConfirmSelect();
      } else {
        gameAudio.playErrorBuzz();
      }
    };
    reader.onerror = () => {
      setImportResult({
        ok: false,
        error: 'Could not read the selected file locally. Please try again.',
        importedCount: 0,
        skippedDuplicates: 0,
        skippedInvalid: 0,
        warnings: [],
      });
      gameAudio.playErrorBuzz();
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleRemoveCustomDeck = (deckId: string) => {
    setCustomDecks((prev) => {
      const next = prev.filter((d) => d.id !== deckId);
      saveCustomDecks(next);
      return next;
    });
    if (activeCustomDeckId === deckId) {
      setActiveCustomDeckId(null);
      activeCustomDeckIdRef.current = null;
    }
    gameAudio.playCrispClick();
  };

  const applyMergedJsonText = (rawText: string) => {
    const result = parseAndMergeVocabJson(
      rawText,
      mergedVocabRef.current,
      mergeTargetStage,
    );
    if (!result.ok) {
      setMergeStatus({
        tone: 'error',
        text: result.error ?? 'Could not import the selected JSON file.',
      });
      gameAudio.playErrorBuzz();
      return;
    }

    if (result.addedCount === 0) {
      setMergeStatus({tone: 'info', text: result.message});
      gameAudio.playCrispClick();
      return;
    }

    mergedVocabRef.current = result.mergedTotal;
    setMergedVocab(result.mergedTotal);
    saveMergedVocab(result.mergedTotal);
    setMergeStatus({tone: 'success', text: result.message});

    const currentStage =
      gameStateRef.current.status === 'START'
        ? chosenStartStage
        : gameStateRef.current.level;
    const clampedStage = Math.max(
      1,
      Math.min(TOTAL_STAGES, currentStage),
    ) as StageDeckNumber;
    if (!activeCustomDeckIdRef.current && result.addedByHsk[clampedStage] > 0) {
      setGlossaryDeckStage(clampedStage);
      setGlossaryScope('deck');
    } else {
      setGlossaryScope('imported');
    }

    gameAudio.playConfirmSelect();
  };

  const handleMergeJsonFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    // Reset value immediately so selecting the same file again still triggers onChange
    e.target.value = '';
    if (!file) return;

    const onReadError = () => {
      setMergeStatus({
        tone: 'error',
        text: 'Could not read the selected JSON file locally. Please try again.',
      });
      gameAudio.playErrorBuzz();
    };

    if (typeof file.text === 'function') {
      file.text().then(applyMergedJsonText).catch(onReadError);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      applyMergedJsonText(text);
    };
    reader.onerror = onReadError;
    reader.readAsText(file, 'utf-8');
  };

  const handleClearMergedVocab = () => {
    const prevCount = mergedVocabRef.current.length;
    if (prevCount === 0) return;
    mergedVocabRef.current = [];
    setMergedVocab([]);
    clearMergedVocabStorage();
    setGlossaryScope((prev) =>
      prev === 'imported'
        ? gameStateRef.current.status === 'PLAYING'
          ? 'board'
          : 'deck'
        : prev,
    );
    setMergeStatus({
      tone: 'info',
      text: `Cleared ${prevCount} imported word${prevCount === 1 ? '' : 's'}. Built-in ${TOTAL_STAGES}-deck vocabulary restored.`,
    });
    gameAudio.playCrispClick();
  };

  const allHskDecks = getMergedVocabDecks(mergedVocab);
  const activeDeck = getDeckForStage(gameState.level, mergedVocab);
  const previewDeck = getDeckForStage(chosenStartStage, mergedVocab);
  const nextStageDeck = getDeckForStage(
    Math.min(TOTAL_STAGES, gameState.level + 1),
    mergedVocab,
  );
  const activeCustomDeck = activeCustomDeckId
    ? (customDecks.find((d) => d.id === activeCustomDeckId) ?? null)
    : null;
  const viewingCustomInGlossary =
    glossaryDeckStage === 'custom' && Boolean(activeCustomDeck);
  const resolvedGlossaryStage =
    typeof glossaryDeckStage === 'number'
      ? glossaryDeckStage
      : gameState.status === 'START'
        ? chosenStartStage
        : gameState.level;
  const glossaryDeck = getDeckForStage(resolvedGlossaryStage, mergedVocab);
  const allHskWordIds = new Set(
    allHskDecks.flatMap((d) => d.words.map((w) => w.id)),
  );
  const totalActiveLexiconCount = TOTAL_LEXICON_COUNT + mergedVocab.length;
  const builtInMasteredSet = new Set(localProgress.masteredIds);
  const builtInMasteredCount = localProgress.masteredIds.filter((id) =>
    allHskWordIds.has(id),
  ).length;
  const activePoolGlossaryWords =
    viewingCustomInGlossary && activeCustomDeck
      ? activeCustomDeck.words
      : glossaryDeck.words;
  const isViewingActiveBoardDeck =
    gameState.status === 'PLAYING' &&
    stageGlossaryWords.length > 0 &&
    (activeCustomDeck
      ? viewingCustomInGlossary
      : resolvedGlossaryStage === gameState.level);
  const effectiveGlossaryScope: 'board' | 'deck' | 'imported' =
    glossaryScope === 'imported' && mergedVocab.length === 0
      ? isViewingActiveBoardDeck
        ? 'board'
        : 'deck'
      : glossaryScope === 'board' && !isViewingActiveBoardDeck
        ? 'deck'
        : glossaryScope;
  const displayedGlossaryWords =
    effectiveGlossaryScope === 'imported'
      ? mergedVocab
      : effectiveGlossaryScope === 'board'
        ? stageGlossaryWords
        : activePoolGlossaryWords;
  const isVietnameseMode =
    learningMode === 'hanzi-vietnamese' ||
    learningMode === 'pinyin-vietnamese';
  const isMusicPlaying =
    gameState.status === 'PLAYING' &&
    !isGameMenuOpen &&
    !isHowToPlayOpen &&
    !isGlossaryOpen &&
    !isImportModalOpen;

  const isLowTime =
    !relaxedMode &&
    typeof gameState.timer === 'number' &&
    gameState.timer <= 25;

  return (
    <div
      className="fixed inset-0 w-screen h-[100dvh] overflow-hidden touch-none flex flex-col bg-[#F5F1E5] text-[#1A2D29] select-none"
      style={{
        fontFamily: THEME.fontFamily,
        WebkitTapHighlightColor: 'transparent',
      }}>
      {!assetsReady && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#FCF8EE] text-[#1E4640]">
          <div className="text-lg font-bold tracking-wide">
            Preparing Porcelain Tiles...
          </div>
        </div>
      )}

      <BackgroundMusic
        url={BACKGROUND_MUSIC_URL}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={getConfig('defaultMusicVolume')}
      />

      {/* COMPACT DEDICATED TOP HUD BAR (Fits 360px portrait in max 2 rows & <=56px single-row landscape; top-right strictly reserved for Menu) */}
      <header
        className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1 sm:gap-x-1.5 gap-y-1 px-1.5 sm:px-3 pb-1.5 bg-[#FFFDF8]/95 border-b border-[#D8CEB8] shadow-sm z-20 shrink-0"
        style={{paddingTop: 'max(0.375rem, env(safe-area-inset-top, 0px))'}}>
        {/* Row 1 Left: Core Stage / Score / Pairs / Timer Readouts */}
        <div className="order-1 flex flex-wrap items-center gap-1 sm:gap-1.5 min-w-0 flex-1 sm:flex-none">
          {/* Level / Deck Readout */}
          <div className="px-1.5 py-0.5 rounded-md bg-[#E8F4EE] border border-[#BBDAD0] text-[#154C3B] text-[10px] sm:text-xs font-bold whitespace-nowrap flex items-center gap-1 min-w-0">
            <span className="max-w-[104px] sm:max-w-[175px] truncate">
              {activeCustomDeck ? 'Custom' : activeDeck.name}
            </span>
            <span className="hidden xl:inline font-semibold text-[#2A6656] max-w-[140px] truncate">
              · {activeCustomDeck ? activeCustomDeck.name : activeDeck.subtitle}
            </span>
          </div>

          {/* Score & Combo Pill */}
          <div className="px-1.5 py-0.5 rounded-md bg-[#FDF6E6] border border-[#E8CE96] text-[#7D4F09] text-[10px] sm:text-xs font-bold whitespace-nowrap flex items-center gap-1">
            <Star size={12} className="text-[#D48315] shrink-0" />
            <span>{gameState.score}</span>
            {comboDisplay >= 2 && (
              <span className="px-1 rounded bg-[#D95344] text-white text-[10px] font-extrabold">
                {comboDisplay}x
              </span>
            )}
          </div>

          {/* Available Pairs Counter */}
          <div
            className={`px-1.5 py-0.5 rounded-md border text-[10px] sm:text-xs font-bold whitespace-nowrap flex items-center gap-1 ${
              availablePairsCount === 0 && remainingPairsCount > 0
                ? 'bg-[#FCEBE8] border-[#D95344] text-[#A53226] animate-pulse'
                : 'bg-[#F4F7F5] border-[#C9D6D0] text-[#284740]'
            }`}>
            <Sparkles size={11} className="shrink-0" />
            <span>
              {availablePairsCount}
              <span className="hidden xl:inline"> open</span> /{' '}
              {remainingPairsCount}
            </span>
          </div>

          {/* Timer or Relaxed Badge */}
          <div
            className={`px-1.5 py-0.5 rounded-md border text-[10px] sm:text-xs font-bold whitespace-nowrap flex items-center gap-1 ${
              relaxedMode
                ? 'bg-[#E8F0FC] border-[#BBD1F4] text-[#1B498F]'
                : isLowTime
                  ? 'bg-[#FCEBE8] border-[#D95344] text-[#A53226] animate-pulse'
                  : 'bg-[#FBF8F0] border-[#DBD2BD] text-[#284740]'
            }`}>
            <Clock size={11} className="shrink-0" />
            <span>
              {relaxedMode
                ? 'Relaxed'
                : formatTime(gameState.timer ?? getConfig('baseStageTimeSec'))}
            </span>
          </div>
        </div>

        {/* Top-Right Exclusively Reserved for Persistent Game Menu Button */}
        <button
          type="button"
          onClick={() => {
            gameAudio.playCrispClick();
            if (gameState.status === 'PLAYING') {
              setIsGameMenuOpen((open) => !open);
            } else {
              setIsHowToPlayOpen(true);
            }
          }}
          aria-label="Open Game Menu"
          className="order-2 sm:order-3 shrink-0 min-h-[38px] sm:min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#1E4640] hover:bg-[#2B5D55] active:scale-95 text-[#FFFDF8] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors touch-manipulation">
          <Menu size={14} />
          <span>Menu</span>
        </button>

        {/* Row 2 on Portrait (full width, touch-friendly targets) / Inline Center on Landscape */}
        <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 flex flex-wrap items-center justify-between sm:justify-start gap-1 min-w-0">
          {/* Learning Mode Switcher Tabs (compact segmented control, fits 360px portrait & desktop) */}
          <div
            role="tablist"
            aria-label="Learning mode"
            className="flex flex-wrap items-center gap-0.5 p-0.5 rounded-lg bg-[#EFE9DA] border border-[#D4C9B0] min-w-0">
            {LEARNING_MODE_OPTIONS.map((opt) => {
              const active = learningMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={opt.label}
                  aria-label={opt.label}
                  onClick={() => handleSwitchMode(opt.id)}
                  className={`pointer-events-auto min-h-[34px] sm:min-h-[30px] px-1 sm:px-1.5 lg:px-2 py-1 rounded-md text-[10px] sm:text-[11px] lg:text-xs font-extrabold whitespace-nowrap transition-colors active:scale-95 touch-manipulation ${
                    active
                      ? 'bg-[#1E4640] text-[#FFFDF8] shadow-sm'
                      : 'text-[#284740] hover:bg-[#E4DCC7]'
                  }`}>
                  <span className="max-[400px]:inline hidden">
                    {opt.id === 'beginner' ? '双' : opt.compactLabel}
                  </span>
                  <span className="hidden min-[401px]:inline sm:hidden">
                    {opt.compactLabel}
                  </span>
                  <span className="hidden sm:inline 2xl:hidden">
                    {opt.shortLabel}
                  </span>
                  <span className="hidden 2xl:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Gameplay Fairness Buttons (only active during PLAYING) */}
          {gameState.status === 'PLAYING' && (
            <div className="flex flex-wrap items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={handleUseHint}
                title="Highlight a valid pair (H)"
                className="pointer-events-auto min-h-[36px] sm:min-h-[32px] px-1.5 sm:px-2 py-1 rounded-lg bg-[#E8F6EF] hover:bg-[#D4EDE1] active:scale-95 border border-[#8AC9AE] text-[#115D42] text-[10px] sm:text-xs font-bold whitespace-nowrap transition-colors flex items-center gap-0.5 sm:gap-1 touch-manipulation">
                <Zap size={11} className="shrink-0" />
                <span className="max-[400px]:hidden">
                  Hint{relaxedMode ? '' : ` (${hintsLeft})`}
                </span>
                <span className="min-[401px]:hidden">
                  {relaxedMode ? 'Hint' : `${hintsLeft}`}
                </span>
              </button>

              <button
                type="button"
                onClick={handleShuffleBoard}
                title="Reshuffle remaining tiles (R)"
                className={`pointer-events-auto min-h-[36px] sm:min-h-[32px] px-1.5 sm:px-2 py-1 rounded-lg border text-[10px] sm:text-xs font-bold whitespace-nowrap transition-colors active:scale-95 flex items-center gap-0.5 sm:gap-1 touch-manipulation ${
                  availablePairsCount === 0 && remainingPairsCount > 0
                    ? 'bg-[#D95344] border-[#A53226] text-white shadow animate-pulse'
                    : 'bg-[#FDF4E2] hover:bg-[#F9E8C4] border-[#E4BE72] text-[#7D4F09]'
                }`}>
                <RotateCw size={11} className="shrink-0" />
                <span className="max-[400px]:hidden">Shuffle</span>
                <span className="min-[401px]:hidden">Mix</span>
              </button>

              {learningMode !== 'hanzi-pinyin' &&
                learningMode !== 'pinyin-vietnamese' && (
                  <button
                    type="button"
                    onClick={handleTogglePinyin}
                    title="Toggle Pinyin visibility (+25% points when hidden)"
                    className={`pointer-events-auto min-h-[36px] sm:min-h-[32px] px-1.5 sm:px-2 py-1 rounded-lg border text-[10px] sm:text-xs font-bold whitespace-nowrap transition-colors active:scale-95 touch-manipulation ${
                      showPinyin
                        ? 'bg-[#F4F7F5] hover:bg-[#E7EFEC] border-[#C2D1CC] text-[#27463F]'
                        : 'bg-[#1F7A63] border-[#155746] text-white'
                    }`}>
                    <span className="max-[400px]:hidden">
                      {showPinyin ? 'Pinyin: On' : 'Pinyin: Off +25%'}
                    </span>
                    <span className="min-[401px]:hidden">
                      {showPinyin ? 'PY:On' : 'PY:Off'}
                    </span>
                  </button>
                )}

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setMergeStatus(null);
                  const currentStage = Math.max(
                    1,
                    Math.min(TOTAL_STAGES, gameStateRef.current.level),
                  ) as StageDeckNumber;
                  setGlossaryDeckStage(
                    activeCustomDeckIdRef.current ? 'custom' : currentStage,
                  );
                  setMergeTargetStage(currentStage);
                  setGlossaryScope('board');
                  setIsGlossaryOpen(true);
                }}
                title="Study Glossary & Import JSON"
                className="pointer-events-auto min-h-[36px] sm:min-h-[32px] px-1.5 sm:px-2 py-1 rounded-lg bg-[#EFF4FC] hover:bg-[#E0EBFA] border border-[#B5CCF0] text-[#1B498F] text-[10px] sm:text-xs font-bold whitespace-nowrap transition-colors active:scale-95 flex items-center gap-0.5 sm:gap-1 touch-manipulation">
                <Info size={11} className="shrink-0" />
                <span>Words</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* PLAYFIELD CANVAS CONTAINER (Flex-1, min-h-0, orientation-adaptive aspect calc, no object-fit distortion) */}
      {assetsReady && (
        <div
          className="flex-1 w-full min-h-0 relative flex items-center justify-center bg-[#EDF2EA] overflow-hidden"
          style={{
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
          }}>
          <canvas
            ref={canvasRef}
            width={canvasWidth}
            height={canvasHeight}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerLeave={handleCanvasPointerLeave}
            style={{
              aspectRatio: `${canvasWidth} / ${canvasHeight}`,
              width: `min(100%, calc(100dvh * ${canvasWidth} / ${canvasHeight}))`,
              touchAction: 'none',
            }}
            className="h-auto max-w-full max-h-full cursor-pointer shadow-xl touch-none"
          />

          {/* Non-blocking Match Reinforcement Pill (nested cleanly in top board padding, fits 360px cleanly) */}
          {gameState.status === 'PLAYING' && matchBanner && (
            <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none max-w-[95%]">
              <div
                key={matchBanner.id}
                className="px-2.5 sm:px-3 py-1 rounded-full bg-[#FFFDF8]/95 border-2 shadow-md flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm max-w-full overflow-hidden"
                style={{
                  borderColor: THEME.tones[matchBanner.vocab.tone].color,
                }}>
                <span className="text-sm sm:text-lg font-black text-[#1A2D29] shrink-0">
                  {matchBanner.vocab.hanzi}
                </span>
                <span
                  className="font-bold shrink-0"
                  style={{color: THEME.tones[matchBanner.vocab.tone].text}}>
                  {matchBanner.vocab.pinyin}
                </span>
                <span
                  className="text-[#47615A] font-semibold leading-snug truncate min-w-0"
                  style={
                    isVietnameseMode
                      ? {fontFamily: THEME.vietnameseFontFamily}
                      : undefined
                  }>
                  {getVocabMeaning(matchBanner.vocab, learningMode)}
                </span>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0"
                  style={{
                    backgroundColor:
                      THEME.tones[matchBanner.vocab.tone].softBg,
                    color: THEME.tones[matchBanner.vocab.tone].text,
                  }}>
                  T{THEME.tones[matchBanner.vocab.tone].label}
                </span>
                <span className="font-extrabold text-[#1C8560] shrink-0">
                  +{matchBanner.points}
                </span>
              </div>
            </div>
          )}

          {/* Subtle Non-Blocking Toast (Hint / Shuffle / Deadlock notice) */}
          {gameState.status === 'PLAYING' && toastMessage && !matchBanner && (
            <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none max-w-[95%]">
              <div
                className="px-3 py-1 rounded-full bg-[#1E4640]/92 text-[#FFFDF8] text-xs font-bold shadow-md truncate max-w-full leading-snug"
                style={
                  isVietnameseMode
                    ? {fontFamily: THEME.vietnameseFontFamily}
                    : undefined
                }>
                {toastMessage}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== START MENU OVERLAY ==================== */}
      {gameState.status === 'START' && !autoStartPending && assetsReady && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFFDF8] text-[#1A2D29] border-2 border-[#2B5852] rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            {/* Title & Mastery Badge */}
            <div className="w-full flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2 min-w-0">
                <h1 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-[#1E4640] leading-tight tracking-tight">
                  Hanzi Tiles
                </h1>
                <span className="text-base sm:text-lg font-extrabold text-[#D95344]">
                  汉字牌
                </span>
              </div>
              <div className="shrink-0 px-2 py-0.5 rounded-full bg-[#E8F6EF] border border-[#9CD3BC] text-[#115D42] text-[11px] font-extrabold">
                {builtInMasteredCount}/{totalActiveLexiconCount} Words
              </div>
            </div>

            <p className="w-full text-xs sm:text-sm text-[#47615A] leading-snug line-clamp-2 [@media(max-height:450px)]:hidden">
              Match sunlit Mandarin porcelain tiles across{' '}
              {allHskDecks.length} decks (HSK 1–4 &amp;{' '}
              {Math.max(0, allHskDecks.length - 4)} workplace decks ·{' '}
              {totalActiveLexiconCount} words
              {mergedVocab.length > 0 ? ` · +${mergedVocab.length} imported` : ''}
              ) or your own offline JSON/CSV deck.
            </p>

            {/* Primary CTA ALWAYS ABOVE selectors so it never clips below 800x360 fold */}
            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={handleStartChosenStage}
                autoFocus
                data-testid="start-button"
                className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-[#1F7A63] hover:bg-[#176350] active:scale-[0.98] text-white font-extrabold text-base sm:text-lg [@media(max-height:450px)]:text-sm shadow-md transition-colors flex items-center justify-center gap-2">
                <Play size={20} className="shrink-0" />
                <span className="truncate">
                  {activeCustomDeck
                    ? `PLAY ${activeCustomDeck.name.toUpperCase()}`
                    : `START ${previewDeck.name.toUpperCase()}`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-[#F4EFE0] hover:bg-[#EAE1CA] border border-[#D4C8AE] text-[#1E4640] font-bold text-sm sm:text-base [@media(max-height:450px)]:text-sm transition-colors flex items-center justify-center gap-2">
                <HelpCircle size={18} />
                <span>How to Play</span>
              </button>
            </div>

            {/* Learning Mode & Pacing Selectors */}
            <div className="w-full flex flex-col gap-1.5">
              <div className="w-full grid grid-cols-2 [@media(max-height:450px)]:grid-cols-5 gap-1.5">
                {LEARNING_MODE_OPTIONS.map((opt, idx) => {
                  const active = learningMode === opt.id;
                  const isSpanFullOnTwoCol =
                    idx === LEARNING_MODE_OPTIONS.length - 1;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.label}
                      aria-label={opt.label}
                      onClick={() => handleSwitchMode(opt.id)}
                      className={`min-h-[42px] [@media(max-height:450px)]:min-h-0 px-1.5 sm:px-2 py-2 [@media(max-height:450px)]:py-1.5 rounded-lg border text-[11px] sm:text-xs font-extrabold leading-tight transition-colors touch-manipulation min-w-0 ${
                        isSpanFullOnTwoCol
                          ? 'col-span-2 [@media(max-height:450px)]:col-span-1'
                          : ''
                      } ${
                        active
                          ? 'bg-[#1E4640] border-[#1E4640] text-[#FFFDF8] shadow-sm'
                          : 'bg-[#FAF6EC] hover:bg-[#F2EAD8] border-[#D8CEB8] text-[#284740]'
                      }`}>
                      <span className="[@media(max-height:450px)]:hidden block truncate">
                        {opt.label}
                      </span>
                      <span className="hidden [@media(max-height:450px)]:inline whitespace-nowrap">
                        {opt.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="w-full grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRelaxedMode(false);
                    gameAudio.playCrispClick();
                  }}
                  className={`min-h-[42px] [@media(max-height:450px)]:min-h-0 px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors flex items-center justify-center gap-1.5 touch-manipulation ${
                    !relaxedMode
                      ? 'bg-[#FDF1D6] border-[#D48315] text-[#8A5307]'
                      : 'bg-[#FAF6EC] border-[#D8CEB8] text-[#556E67]'
                  }`}>
                  <Clock size={13} />
                  <span>Timed Challenge</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRelaxedMode(true);
                    gameAudio.playCrispClick();
                  }}
                  className={`min-h-[42px] [@media(max-height:450px)]:min-h-0 px-2 py-1.5 rounded-lg border text-xs font-bold transition-colors flex items-center justify-center gap-1.5 touch-manipulation ${
                    relaxedMode
                      ? 'bg-[#E6EFFC] border-[#2A67C2] text-[#1B498F]'
                      : 'bg-[#FAF6EC] border-[#D8CEB8] text-[#556E67]'
                  }`}>
                  <Sparkles size={13} />
                  <span>Relaxed Study</span>
                </button>
              </div>
            </div>

            {/* All 13 Built-In Vocabulary Decks (scrollable responsive grid, zero horizontal overflow) */}
            <div className="w-full max-h-[168px] [@media(max-height:450px)]:max-h-[96px] overflow-y-auto overflow-x-hidden pr-0.5 grid grid-cols-2 sm:grid-cols-4 [@media(max-height:450px)]:grid-cols-4 gap-1.5 touch-auto">
              {allHskDecks.map((deck) => {
                const selected =
                  !activeCustomDeck && chosenStartStage === deck.stage;
                const masteredInDeck = deck.words.reduce(
                  (acc, w) => acc + (builtInMasteredSet.has(w.id) ? 1 : 0),
                  0,
                );
                return (
                  <button
                    key={deck.stage}
                    type="button"
                    title={`${deck.name} — ${deck.subtitle} (${deck.zhName})`}
                    onClick={() => {
                      setActiveCustomDeckId(null);
                      activeCustomDeckIdRef.current = null;
                      setChosenStartStage(deck.stage);
                      gameAudio.playCrispClick();
                    }}
                    className={`min-h-[50px] [@media(max-height:450px)]:min-h-0 p-1.5 rounded-lg border text-left transition-colors touch-manipulation min-w-0 ${
                      selected
                        ? 'bg-[#E7F5EE] border-[#1F7A63] ring-2 ring-[#1F7A63]/30'
                        : 'bg-[#FAF7F0] hover:bg-[#F2ECE0] border-[#DCD2BC]'
                    }`}>
                    <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-extrabold text-[#1E4640] min-w-0">
                      <span className="truncate">{deck.name}</span>
                      <span className="text-[#D95344] shrink-0">
                        {deck.zhName.slice(0, 2)}
                      </span>
                    </div>
                    <div className="text-[9px] sm:text-[10px] font-semibold text-[#4E6962] truncate">
                      {deck.subtitle}
                    </div>
                    <div className="text-[9px] sm:text-[10px] font-bold text-[#1C8560]">
                      {masteredInDeck}/{deck.words.length}w
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Vocabulary Section & Offline Local JSON/CSV Import Button */}
            <div className="w-full flex flex-col gap-1.5 pt-0.5">
              {customDecks.length > 0 && (
                <div className="w-full flex flex-wrap gap-1.5">
                  {customDecks.map((cdeck) => {
                    const isSelected = activeCustomDeckId === cdeck.id;
                    return (
                      <div
                        key={cdeck.id}
                        className={`flex items-center rounded-lg border text-xs font-bold transition-colors max-w-full ${
                          isSelected
                            ? 'bg-[#FDF4DF] border-[#D48315] ring-2 ring-[#D48315]/30 text-[#7D4F09]'
                            : 'bg-[#FAF6EC] border-[#D8CEB8] text-[#284740]'
                        }`}>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCustomDeckId(cdeck.id);
                            activeCustomDeckIdRef.current = cdeck.id;
                            gameAudio.playCrispClick();
                          }}
                          className="px-2 py-1 flex items-center gap-1.5 min-w-0">
                          <Package
                            size={12}
                            className="shrink-0 text-[#D48315]"
                          />
                          <span className="truncate max-w-[140px]">
                            {cdeck.name}
                          </span>
                          <span className="text-[10px] opacity-80 shrink-0">
                            ({cdeck.words.length}w)
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${cdeck.name}`}
                          title="Remove custom deck"
                          onClick={() => handleRemoveCustomDeck(cdeck.id)}
                          className="px-1.5 py-1 text-[#8C4A40] hover:text-[#B3392B] border-l border-[#E0D6C0]">
                          <X size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="w-full grid grid-cols-[1fr_auto] gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setImportResult(null);
                    setIsImportModalOpen(true);
                  }}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#FDF5E4] hover:bg-[#F8E9C8] active:scale-[0.99] border border-[#DFB96B] text-[#7D4F09] font-extrabold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 min-w-0">
                  <Package size={15} className="shrink-0" />
                  <span className="truncate">Import Custom JSON/CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setMergeStatus(null);
                    const targetStage = Math.max(
                      1,
                      Math.min(TOTAL_STAGES, chosenStartStage),
                    ) as StageDeckNumber;
                    setGlossaryDeckStage(
                      activeCustomDeckIdRef.current ? 'custom' : targetStage,
                    );
                    setMergeTargetStage(targetStage);
                    setGlossaryScope('deck');
                    setIsGlossaryOpen(true);
                  }}
                  title={`Browse all ${allHskDecks.length} Decks & Merge JSON`}
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-[#EFF4FC] hover:bg-[#E0EBFA] active:scale-[0.99] border border-[#B5CCF0] text-[#1B498F] font-extrabold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 shrink-0 touch-manipulation">
                  <Info size={15} className="shrink-0" />
                  <span>Words</span>
                </button>
              </div>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== IN-GAME PAUSE / GAME MENU OVERLAY ==================== */}
      {isGameMenuOpen && gameState.status === 'PLAYING' && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFFDF8] text-[#1A2D29] border-2 border-[#2B5852] rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="w-full flex items-center justify-between">
              <h2 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black text-[#1E4640] leading-tight">
                Game Menu
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#F4EFE0] border border-[#D8CEB8] text-xs font-bold text-[#47615A] max-w-[180px] truncate">
                {activeCustomDeck
                  ? `Custom · ${activeCustomDeck.name}`
                  : `${activeDeck.name} · ${activeDeck.zhName}`}
              </span>
            </div>

            {/* ONLY Resume is full-width (Row 1 of 4) */}
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-[#1F7A63] hover:bg-[#176350] text-white font-extrabold text-base sm:text-lg [@media(max-height:450px)]:text-sm shadow-md transition-colors flex items-center justify-center gap-2">
              <Play size={19} />
              <span>Resume</span>
            </button>

            {/* ALL Secondary Controls in 2-Column Grid (Rows 2-4) */}
            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={handleTryLevelAgain}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#FDF4E2] hover:bg-[#F7E5C0] border border-[#DFB96B] text-[#7D4F09] font-bold text-sm transition-colors flex items-center justify-center gap-1.5">
                <RotateCw size={16} />
                <span>Try Level Again</span>
              </button>

              <button
                type="button"
                onClick={handleQuitToMenu}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#FCEBE8] hover:bg-[#F7D7D1] border border-[#E4A196] text-[#9E2E22] font-bold text-sm transition-colors flex items-center justify-center gap-1.5">
                <Home size={16} />
                <span>Quit to Menu</span>
              </button>

              <button
                type="button"
                onClick={handleToggleSfx}
                className={`min-h-[48px] px-3 py-2 rounded-xl border font-bold text-sm transition-colors flex items-center justify-center gap-1.5 ${
                  sfxMuted
                    ? 'bg-[#EEF1F0] border-[#C4CFCB] text-[#5B6E68]'
                    : 'bg-[#E8F6EF] border-[#96CFB8] text-[#115D42]'
                }`}>
                {sfxMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                <span>SFX: {sfxMuted ? 'Off' : 'On'}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleMusic}
                className={`min-h-[48px] px-3 py-2 rounded-xl border font-bold text-sm transition-colors flex items-center justify-center gap-1.5 ${
                  musicMuted
                    ? 'bg-[#EEF1F0] border-[#C4CFCB] text-[#5B6E68]'
                    : 'bg-[#E8F6EF] border-[#96CFB8] text-[#115D42]'
                }`}>
                {musicMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                <span>Music: {musicMuted ? 'Off' : 'On'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAssistOn((v) => !v);
                  gameAudio.playCrispClick();
                }}
                className={`min-h-[48px] px-3 py-2 rounded-xl border font-bold text-sm transition-colors flex items-center justify-center gap-1.5 ${
                  assistOn
                    ? 'bg-[#E6EFFC] border-[#78A6E8] text-[#1B498F]'
                    : 'bg-[#FAF6EC] border-[#D8CEB8] text-[#3A534D]'
                }`}>
                <Sparkles size={16} />
                <span>Assist: {assistOn ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] px-3 py-2 rounded-xl bg-[#F4EFE0] hover:bg-[#EAE1CA] border border-[#D4C8AE] text-[#1E4640] font-bold text-sm transition-colors flex items-center justify-center gap-1.5">
                <HelpCircle size={16} />
                <span>How to Play</span>
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== IMPORT CUSTOM JSON/CSV MODAL (100% OFFLINE) ==================== */}
      {isImportModalOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFFDF8] text-[#1A2D29] border-2 border-[#2B5852] rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="w-full flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Package size={20} className="text-[#D48315] shrink-0" />
                <h2 className="text-xl sm:text-2xl [@media(max-height:450px)]:text-lg font-black text-[#1E4640] leading-tight truncate">
                  Import Custom Deck
                </h2>
              </div>
              <span className="shrink-0 px-2 py-0.5 rounded-full bg-[#E8F6EF] border border-[#9CD3BC] text-[#115D42] text-[10px] font-extrabold">
                100% Offline
              </span>
            </div>

            {/* Optional Custom Deck Name Input */}
            <div className="w-full flex flex-col gap-1">
              <label
                htmlFor="custom-deck-name"
                className="text-[11px] font-extrabold text-[#3A564F]">
                Deck Name (optional — defaults to filename)
              </label>
              <input
                id="custom-deck-name"
                type="text"
                value={importDeckName}
                onChange={(e) => setImportDeckName(e.target.value)}
                placeholder="e.g. HSK 5 Favorites or Travel List"
                maxLength={32}
                className="w-full px-3 py-2 rounded-xl bg-[#FAF7EF] border border-[#D4C8AE] text-xs sm:text-sm font-semibold text-[#1A2D29] focus:outline-none focus:ring-2 focus:ring-[#1F7A63]"
              />
            </div>

            {/* Hidden Native File Input + Trigger Button */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,.txt,application/json,text/csv"
              onChange={handleCustomFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                fileInputRef.current?.click();
              }}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#1F7A63] hover:bg-[#176350] active:scale-[0.99] text-white font-extrabold text-sm sm:text-base shadow-md transition-colors flex items-center justify-center gap-2">
              <Package size={18} />
              <span>Choose Local JSON or CSV File</span>
            </button>

            {/* Validation Feedback Banner */}
            {importResult && (
              <div
                className={`w-full p-2.5 rounded-xl border text-xs flex flex-col gap-1.5 ${
                  importResult.ok
                    ? 'bg-[#E8F6EF] border-[#7EC3A5] text-[#115D42]'
                    : 'bg-[#FCEBE8] border-[#DF8A7E] text-[#9E2E22]'
                }`}>
                {importResult.ok && importResult.deck ? (
                  <>
                    <div className="font-extrabold">
                      Imported &ldquo;{importResult.deck.name}&rdquo; —{' '}
                      {importResult.importedCount} unique words saved locally!
                    </div>
                    {(importResult.skippedDuplicates > 0 ||
                      importResult.skippedInvalid > 0) && (
                      <div className="text-[11px] opacity-90">
                        Skipped {importResult.skippedDuplicates} duplicate(s),{' '}
                        {importResult.skippedInvalid} invalid row(s).
                      </div>
                    )}
                    {importResult.warnings.map((w, idx) => (
                      <div
                        key={idx}
                        className="text-[11px] font-semibold text-[#7D4F09] bg-[#FDF4DF] border border-[#E6C782] rounded-lg px-2 py-1">
                        {w}
                      </div>
                    ))}
                    <button
                      type="button"
                      autoFocus
                      onClick={() => {
                        if (importResult.deck) {
                          startRun(
                            1,
                            0,
                            learningModeRef.current,
                            relaxedModeRef.current,
                            importResult.deck,
                          );
                        }
                      }}
                      className="w-full min-h-[44px] mt-0.5 px-3 py-2 rounded-lg bg-[#1E4640] hover:bg-[#2A5E56] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors">
                      <Play size={15} />
                      <span>Play {importResult.deck.name} Now</span>
                    </button>
                  </>
                ) : (
                  <div className="font-bold">{importResult.error}</div>
                )}
              </div>
            )}

            {/* Format Preview & Local Sample Downloads */}
            <div className="w-full p-2.5 rounded-xl bg-[#F8F4E9] border border-[#DFD5BF] text-[11px] text-[#335049] flex flex-col gap-1.5 overflow-x-hidden">
              <div className="font-extrabold text-[#1E4640]">
                Supported Local Formats:
              </div>
              <div className="break-words">
                <strong>CSV:</strong>{' '}
                <code className="px-1 py-0.5 rounded bg-[#EFE8D5] text-[10px] break-all">
                  hanzi,pinyin,english,vietnamese
                </code>{' '}
                (headers optional, UTF-8, quoted commas supported; tone 1–5
                auto-inferred from Pinyin)
              </div>
              <div className="break-words">
                <strong>JSON:</strong>{' '}
                <code className="px-1 py-0.5 rounded bg-[#EFE8D5] text-[10px] break-all">
                  [{`{"hanzi":"苹果","pinyin":"píngguǒ","english":"Apple","vietnamese":"quả táo"}`}]
                </code>{' '}
                or{' '}
                <code className="px-1 py-0.5 rounded bg-[#EFE8D5] text-[10px] break-all">
                  {`{"name":"Deck","words":[...]}`}
                </code>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    downloadSampleVocabFile('json');
                  }}
                  className="px-2 py-1.5 rounded-lg bg-[#FFFDF8] hover:bg-[#EFE8D6] border border-[#D4C8AE] text-[#1E4640] font-bold text-[11px] transition-colors">
                  Download Sample JSON
                </button>
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    downloadSampleVocabFile('csv');
                  }}
                  className="px-2 py-1.5 rounded-lg bg-[#FFFDF8] hover:bg-[#EFE8D6] border border-[#D4C8AE] text-[#1E4640] font-bold text-[11px] transition-colors">
                  Download Sample CSV
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                setIsImportModalOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-[#F4EFE0] hover:bg-[#EAE1CA] border border-[#D4C8AE] text-[#1E4640] font-extrabold text-sm transition-colors flex items-center justify-center gap-2">
              <X size={17} />
              <span>Close</span>
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== STUDY GLOSSARY (WORDS) OVERLAY ==================== */}
      {isGlossaryOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto overflow-x-hidden flex flex-col items-center bg-[#FFFDF8] text-[#1A2D29] border-2 border-[#2B5852] rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            {/* Header Row with Voice On/Off Toggle */}
            <div className="w-full flex flex-wrap items-center justify-between gap-1.5 min-w-0">
              <div className="min-w-0 flex-1">
                <h2 className="text-lg sm:text-xl [@media(max-height:450px)]:text-base font-black text-[#1E4640] leading-tight truncate">
                  {viewingCustomInGlossary && activeCustomDeck
                    ? activeCustomDeck.name
                    : `${glossaryDeck.name} · ${glossaryDeck.zhName}`}
                </h2>
                <p className="text-[11px] text-[#4E6962] truncate">
                  {glossaryHideHanzi || !showPinyin || glossaryHideMeaning
                    ? 'Tap any word to hear audio & reveal answer'
                    : 'Tap any word to hear Mandarin audio'}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setVoiceEnabled((v) => !v);
                    gameAudio.playCrispClick();
                  }}
                  className={`min-h-[36px] px-2 py-1 rounded-lg border text-[11px] sm:text-xs font-bold shrink-0 touch-manipulation transition-colors ${
                    voiceEnabled
                      ? 'bg-[#E8F6EF] border-[#8ECBB1] text-[#115D42]'
                      : 'bg-[#EEF1F0] border-[#C5D0CC] text-[#5B6E68]'
                  }`}>
                  Voice: {voiceEnabled ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            {/* Self-Study Hide/Show Controls: Chữ Hán, Pinyin, Nghĩa (VI/EN) */}
            <div
              className="w-full flex flex-wrap gap-1.5"
              style={{fontFamily: THEME.vietnameseFontFamily}}>
              <button
                type="button"
                aria-pressed={glossaryHideHanzi}
                onClick={() => {
                  setGlossaryHideHanzi((v) => !v);
                  gameAudio.playCrispClick();
                }}
                className={`flex-1 min-w-[88px] min-h-[36px] px-1.5 sm:px-2 py-1 rounded-lg border text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors active:scale-95 touch-manipulation ${
                  !glossaryHideHanzi
                    ? 'bg-[#E8F6EF] border-[#8ECBB1] text-[#115D42]'
                    : 'bg-[#1E4640] border-[#1E4640] text-[#FFFFFF]'
                }`}>
                {glossaryHideHanzi ? 'Chữ Hán: Ẩn' : 'Chữ Hán: Hiện'}
              </button>
              <button
                type="button"
                aria-pressed={!showPinyin}
                onClick={handleTogglePinyin}
                className={`flex-1 min-w-[82px] min-h-[36px] px-1.5 sm:px-2 py-1 rounded-lg border text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors active:scale-95 touch-manipulation ${
                  showPinyin
                    ? 'bg-[#E8F6EF] border-[#8ECBB1] text-[#115D42]'
                    : 'bg-[#1E4640] border-[#1E4640] text-[#FFFFFF]'
                }`}>
                {showPinyin ? 'Pinyin: Hiện' : 'Pinyin: Ẩn'}
              </button>
              <button
                type="button"
                aria-pressed={glossaryHideMeaning}
                onClick={() => {
                  setGlossaryHideMeaning((v) => !v);
                  gameAudio.playCrispClick();
                }}
                className={`flex-1 min-w-[82px] min-h-[36px] px-1.5 sm:px-2 py-1 rounded-lg border text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors active:scale-95 touch-manipulation ${
                  !glossaryHideMeaning
                    ? 'bg-[#E8F6EF] border-[#8ECBB1] text-[#115D42]'
                    : 'bg-[#1E4640] border-[#1E4640] text-[#FFFFFF]'
                }`}>
                {glossaryHideMeaning ? 'Nghĩa: Ẩn' : 'Nghĩa: Hiện'}
              </button>
            </div>

            {/* 13-Deck Horizontal Scrollable Pill Bar inside Glossary (zero page horizontal scroll) */}
            <div
              role="tablist"
              aria-label={`Switch across ${allHskDecks.length} vocabulary decks`}
              className="w-full min-w-0 max-w-full flex items-center gap-1 overflow-x-auto pb-1 touch-auto snap-x">
              {allHskDecks.map((deck) => {
                const isActiveTab =
                  !viewingCustomInGlossary &&
                  resolvedGlossaryStage === deck.stage &&
                  effectiveGlossaryScope !== 'imported';
                const shortTabLabel = getGlossaryTabLabel(
                  deck.stage,
                  deck.name,
                );
                return (
                  <button
                    key={deck.stage}
                    type="button"
                    role="tab"
                    aria-selected={isActiveTab}
                    title={`${deck.stage}. ${deck.name} — ${deck.subtitle} (${deck.words.length} words)`}
                    onClick={() => {
                      setGlossaryDeckStage(deck.stage);
                      setMergeTargetStage(deck.stage as StageDeckNumber);
                      setGlossaryScope('deck');
                      gameAudio.playCrispClick();
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-[11px] font-extrabold whitespace-nowrap shrink-0 snap-start transition-colors touch-manipulation ${
                      isActiveTab
                        ? 'bg-[#1E4640] border-[#1E4640] text-white shadow-sm'
                        : 'bg-[#FAF6EC] hover:bg-[#EFE6D2] border-[#D8CEB8] text-[#284740]'
                    }`}>
                    {deck.stage}. {shortTabLabel}
                  </button>
                );
              })}
            </div>

            {/* Offline JSON Merge Toolbar with 1..13 Target Deck Selector (wraps cleanly at 360px) */}
            <div className="w-full flex flex-wrap items-center justify-between gap-1.5 p-2 rounded-xl bg-[#F6F1E3] border border-[#DFD5BE] min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <input
                  ref={mergeJsonInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleMergeJsonFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    mergeJsonInputRef.current?.click();
                  }}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#1F7A63] hover:bg-[#176350] active:scale-[0.98] text-white font-extrabold text-xs shadow-sm transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 touch-manipulation">
                  <Package size={14} className="shrink-0" />
                  <span>Import JSON</span>
                </button>
                <label className="flex items-center gap-1 min-w-0 text-[11px] font-bold text-[#335049]">
                  <span className="shrink-0 max-[400px]:hidden">Target:</span>
                  <select
                    aria-label={`Default merge target deck (1–${allHskDecks.length})`}
                    value={mergeTargetStage}
                    onChange={(e) => {
                      const val = Math.max(
                        1,
                        Math.min(TOTAL_STAGES, Number(e.target.value) || 1),
                      ) as StageDeckNumber;
                      setMergeTargetStage(val);
                    }}
                    className="min-h-[34px] max-w-[142px] px-1.5 py-1 rounded-lg bg-[#FFFDF8] border border-[#D4C8AE] text-[#1E4640] text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-[#1F7A63]">
                    {allHskDecks.map((deck) => (
                      <option key={deck.stage} value={deck.stage}>
                        {deck.stage}. {getGlossaryTabLabel(deck.stage, deck.name)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                {mergedVocab.length > 0 ? (
                  <>
                    <span className="px-2 py-1 rounded-lg bg-[#E8F6EF] border border-[#96CFB8] text-[#115D42] text-[11px] font-extrabold whitespace-nowrap">
                      +{mergedVocab.length} imported
                    </span>
                    <button
                      type="button"
                      onClick={handleClearMergedVocab}
                      aria-label="Clear merged imported words"
                      title="Remove all merged imported words from localStorage"
                      className="min-h-[34px] px-2 py-1 rounded-lg bg-[#FCEBE8] hover:bg-[#F7D7D1] active:scale-95 border border-[#E4A196] text-[#9E2E22] text-[11px] font-bold whitespace-nowrap transition-colors touch-manipulation">
                      Clear
                    </button>
                  </>
                ) : (
                  <span className="text-[10px] font-semibold text-[#516B64]">
                    Decks 1–{allHskDecks.length}
                  </span>
                )}
              </div>
            </div>

            {/* Inline Import / Merge Feedback Banner */}
            {mergeStatus && (
              <div
                role="status"
                className={`w-full px-2.5 py-2 rounded-xl border text-xs font-bold flex items-start justify-between gap-2 ${
                  mergeStatus.tone === 'success'
                    ? 'bg-[#E8F6EF] border-[#7EC3A5] text-[#115D42]'
                    : mergeStatus.tone === 'info'
                      ? 'bg-[#FDF4DF] border-[#E6C782] text-[#7D4F09]'
                      : 'bg-[#FCEBE8] border-[#DF8A7E] text-[#9E2E22]'
                }`}>
                <span className="leading-snug break-words min-w-0 flex-1">
                  {mergeStatus.text}
                </span>
                <button
                  type="button"
                  aria-label="Dismiss status message"
                  onClick={() => setMergeStatus(null)}
                  className="shrink-0 p-0.5 rounded hover:bg-black/5">
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Scope Filter Tabs (Active Board / Full Deck Pool / Custom / Imported) */}
            {(isViewingActiveBoardDeck ||
              Boolean(activeCustomDeck) ||
              mergedVocab.length > 0) && (
              <div className="w-full flex flex-wrap gap-1.5">
                {isViewingActiveBoardDeck && (
                  <button
                    type="button"
                    onClick={() => {
                      setGlossaryScope('board');
                      gameAudio.playCrispClick();
                    }}
                    className={`flex-1 min-w-[88px] min-h-[34px] px-2 py-1 rounded-lg border text-[11px] sm:text-xs font-bold transition-colors touch-manipulation whitespace-nowrap ${
                      effectiveGlossaryScope === 'board'
                        ? 'bg-[#1E4640] border-[#1E4640] text-white'
                        : 'bg-[#FAF6EC] border-[#D8CEB8] text-[#284740]'
                    }`}>
                    Board ({stageGlossaryWords.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setGlossaryScope('deck');
                    gameAudio.playCrispClick();
                  }}
                  className={`flex-1 min-w-[96px] min-h-[34px] px-2 py-1 rounded-lg border text-[11px] sm:text-xs font-bold transition-colors touch-manipulation whitespace-nowrap truncate ${
                    effectiveGlossaryScope === 'deck'
                      ? 'bg-[#1E4640] border-[#1E4640] text-white'
                      : 'bg-[#FAF6EC] border-[#D8CEB8] text-[#284740]'
                  }`}>
                  {viewingCustomInGlossary && activeCustomDeck
                    ? `Custom (${activeCustomDeck.words.length})`
                    : `All (${activePoolGlossaryWords.length})`}
                </button>
                {activeCustomDeck && !viewingCustomInGlossary && (
                  <button
                    type="button"
                    onClick={() => {
                      setGlossaryDeckStage('custom');
                      setGlossaryScope('deck');
                      gameAudio.playCrispClick();
                    }}
                    className="flex-1 min-w-[88px] min-h-[34px] px-2 py-1 rounded-lg border bg-[#FDF4DF] border-[#E0BD74] text-[#7D4F09] text-[11px] sm:text-xs font-bold transition-colors touch-manipulation whitespace-nowrap truncate">
                    Custom ({activeCustomDeck.words.length})
                  </button>
                )}
                {mergedVocab.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setGlossaryScope('imported');
                      gameAudio.playCrispClick();
                    }}
                    className={`flex-1 min-w-[92px] min-h-[34px] px-2 py-1 rounded-lg border text-[11px] sm:text-xs font-bold transition-colors touch-manipulation whitespace-nowrap ${
                      effectiveGlossaryScope === 'imported'
                        ? 'bg-[#1F7A63] border-[#1F7A63] text-white'
                        : 'bg-[#E8F6EF] border-[#96CFB8] text-[#115D42]'
                    }`}>
                    Imported (+{mergedVocab.length})
                  </button>
                )}
              </div>
            )}

            {/* 4-Field Vocabulary Grid (Hanzi, Pinyin, VI, EN + Independent Self-Study Hide & Tap-to-Reveal) */}
            <div className="w-full grid grid-cols-2 gap-1.5 max-h-[38dvh] overflow-y-auto pr-0.5">
              {displayedGlossaryWords.map((word) => {
                const tStyle = THEME.tones[word.tone];
                const deckBadgeLabel =
                  (word.hsk ?? word.deckId) <= 4
                    ? `HSK ${word.hsk ?? word.deckId}`
                    : `Deck ${word.hsk ?? word.deckId}`;
                const anyFieldHidden =
                  glossaryHideHanzi || !showPinyin || glossaryHideMeaning;
                const isCardRevealed = Boolean(revealedGlossaryIds[word.id]);
                const hideHanzi = glossaryHideHanzi && !isCardRevealed;
                const hidePy = !showPinyin && !isCardRevealed;
                const hideMeaning = glossaryHideMeaning && !isCardRevealed;
                return (
                  <button
                    key={word.id}
                    type="button"
                    onClick={() => {
                      handleReplayWordAudio(word);
                      if (
                        glossaryHideHanzi ||
                        !showPinyin ||
                        glossaryHideMeaning
                      ) {
                        setRevealedGlossaryIds((prev) => ({
                          ...prev,
                          [word.id]: !prev[word.id],
                        }));
                      }
                    }}
                    className={`p-2 rounded-xl border flex flex-col items-stretch text-left transition-colors active:scale-[0.98] gap-1 touch-manipulation ${
                      anyFieldHidden && isCardRevealed
                        ? 'bg-[#F0FAF5] hover:bg-[#E4F4EC] border-[#8ECBB1]'
                        : 'bg-[#FAF7EF] hover:bg-[#F3ECD9] border-[#DDD4BF]'
                    }`}>
                    <div className="w-full flex items-center justify-between gap-1 text-[10px] font-extrabold">
                      <div className="flex items-center gap-1 min-w-0">
                        <span
                          className="px-1.5 py-0.5 rounded-full leading-none shrink-0"
                          style={{
                            backgroundColor: tStyle.softBg,
                            color: tStyle.text,
                          }}>
                          T{tStyle.label}
                        </span>
                        {word.isImported && (
                          <span className="px-1 py-0.5 rounded bg-[#E8F6EF] text-[#115D42] text-[9px] leading-none shrink-0">
                            {deckBadgeLabel}
                          </span>
                        )}
                      </div>
                      <Volume2 size={12} className="text-[#5B756E] shrink-0" />
                    </div>
                    <div className="flex flex-col items-center text-center">
                      <span
                        className="text-lg sm:text-xl font-black leading-tight"
                        style={{color: hideHanzi ? '#7B918B' : '#1A2D29'}}>
                        {hideHanzi ? '？' : word.hanzi}
                      </span>
                      <span
                        className="text-xs font-bold leading-snug break-all"
                        style={{color: hidePy ? '#7B918B' : tStyle.text}}>
                        {hidePy ? '•••' : word.pinyin || '—'}
                      </span>
                    </div>
                    <div className="w-full pt-1 border-t border-[#E6DEC9] flex flex-col gap-0.5 text-[11px] leading-snug">
                      <div className="flex items-baseline gap-1 min-w-0">
                        <span className="shrink-0 px-1 rounded bg-[#E6F3EC] text-[#154C3B] text-[9px] font-extrabold">
                          VI
                        </span>
                        <span
                          className="font-semibold truncate"
                          style={{
                            fontFamily: THEME.vietnameseFontFamily,
                            color: hideMeaning ? '#7B918B' : '#233E38',
                          }}>
                          {hideMeaning ? '•••' : word.vietnamese || '—'}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1 min-w-0">
                        <span className="shrink-0 px-1 rounded bg-[#EFE9DA] text-[#4E5F5A] text-[9px] font-extrabold">
                          EN
                        </span>
                        <span
                          className="font-semibold truncate"
                          style={{
                            color: hideMeaning ? '#7B918B' : '#47615A',
                          }}>
                          {hideMeaning ? '•••' : word.english || '—'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGlossaryOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-[#1E4640] hover:bg-[#2A5C54] text-white font-extrabold text-sm sm:text-base transition-colors flex items-center justify-center gap-2">
              <X size={18} />
              <span>Close Glossary</span>
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== HOW TO PLAY OVERLAY (zIndex 50 over Game Menu) ==================== */}
      {isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFFDF8] text-[#1A2D29] border-2 border-[#2B5852] rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black text-[#1E4640] leading-tight">
              How to Play
            </h2>

            <div className="w-full flex flex-col gap-2 text-xs sm:text-sm text-[#28423C]">
              <div className="p-2.5 rounded-xl bg-[#F8F4E9] border border-[#DFD5BF]">
                <strong className="text-[#1E4640]">1. Pick Free Tiles:</strong>{' '}
                Bright cream tiles with no tile on top and an open left or right
                edge can be selected. Dimmed tiles unlock as you clear neighbors.
              </div>
              <div className="p-2.5 rounded-xl bg-[#F8F4E9] border border-[#DFD5BF]">
                <strong className="text-[#1E4640]">
                  2. Match Mandarin Pairs:
                </strong>{' '}
                Pair matching Hanzi &amp; English, Hanzi &amp; Vietnamese,
                Pinyin &amp; Vietnamese, Hanzi &amp; Pinyin, or identical
                Beginner tiles. Fast streaks build up to a{' '}
                <strong>5x Combo</strong>!
              </div>

              {/* Colorblind-Safe Mandarin Tone Legend */}
              <div className="p-2.5 rounded-xl bg-[#F8F4E9] border border-[#DFD5BF]">
                <div className="font-extrabold text-[#1E4640] mb-1.5">
                  3. Mandarin Tone Colors &amp; Badges:
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                  {([1, 2, 3, 4] as const).map((t) => (
                    <div
                      key={t}
                      className="px-2 py-1 rounded-lg flex items-center gap-1.5 border"
                      style={{
                        backgroundColor: THEME.tones[t].softBg,
                        borderColor: THEME.tones[t].color,
                        color: THEME.tones[t].text,
                      }}>
                      <span>
                        Tone {t} ({THEME.tones[t].contour})
                      </span>
                      <span className="opacity-80">
                        {t === 1
                          ? 'High'
                          : t === 2
                            ? 'Rising'
                            : t === 3
                              ? 'Dipping'
                              : 'Falling'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-[#F8F4E9] border border-[#DFD5BF] text-[11px] sm:text-xs">
                <strong className="text-[#1E4640]">Controls:</strong>{' '}
                {isMobile
                  ? 'Tap any bright tile directly. Use Hint, Shuffle, Pinyin, and Words buttons in the top bar.'
                  : 'Click or tap tiles, or navigate with Arrows / WASD + Enter. Press H for Hint, R to Shuffle, P or Esc for Menu.'}
              </div>
            </div>

            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsHowToPlayOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#1F7A63] hover:bg-[#176350] text-white font-extrabold text-base transition-colors flex items-center justify-center gap-2">
              <X size={18} />
              <span>Close</span>
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== STAGE COMPLETE VOCABULARY RECAP ==================== */}
      {gameState.status === 'LEVEL_COMPLETE' && (
        <MenuOverlay tone="victory" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFFDF8] text-[#1A2D29] border-2 border-[#1F7A63] rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="flex items-center gap-2 text-[#1F7A63]">
              <Trophy size={26} />
              <h2 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black leading-tight">
                {activeDeck.name} Clear!
              </h2>
            </div>

            <div className="w-full flex items-center justify-center gap-3 text-xs sm:text-sm font-bold text-[#33524B]">
              <span className="px-2.5 py-1 rounded-full bg-[#FDF5E4] border border-[#E5C680] text-[#7D4F09]">
                Score: {gameState.score}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#E8F6EF] border border-[#96CFB8] text-[#115D42]">
                Bonus: +{lastStageBonus}
              </span>
            </div>

            {/* Primary CTA placed ABOVE the scrollable word recap */}
            <div className="w-full flex flex-col gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                autoFocus
                data-testid="start-button"
                onClick={handleNextStage}
                className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-xl bg-[#1F7A63] hover:bg-[#176350] text-white font-extrabold text-base [@media(max-height:450px)]:text-sm shadow-md transition-colors flex items-center justify-center gap-2 touch-manipulation">
                <Play size={19} className="shrink-0" />
                <span className="truncate">
                  NEXT LEVEL ({nextStageDeck.name.toUpperCase()})
                </span>
              </button>
              <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
                <button
                  type="button"
                  title={`New Deal (${activeDeck.name})`}
                  onClick={() =>
                    startRun(
                      gameStateRef.current.level,
                      gameStateRef.current.score,
                      undefined,
                      undefined,
                      null,
                    )
                  }
                  className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-[#F4EFE0] hover:bg-[#EAE1CA] border border-[#D4C8AE] text-[#1E4640] font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 touch-manipulation min-w-0">
                  <RotateCw size={16} className="shrink-0" />
                  <span className="truncate">New Deal</span>
                </button>
                <button
                  type="button"
                  onClick={handleQuitToMenu}
                  className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-[#F4EFE0] hover:bg-[#EAE1CA] border border-[#D4C8AE] text-[#1E4640] font-bold text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5 touch-manipulation min-w-0">
                  <Home size={16} className="shrink-0" />
                  <span className="truncate">Main Menu</span>
                </button>
              </div>
            </div>

            {/* Mastered Vocabulary Recap (all 4 fields: Hanzi, Pinyin, VI, EN — tap to hear tone) */}
            <div className="w-full flex flex-col gap-1">
              <div className="text-xs font-extrabold text-[#3A564F] text-center">
                Mastered Words ({stageMatchedWords.length}) — Tap to hear tone
              </div>
              <div className="w-full grid grid-cols-2 gap-1.5 max-h-[30dvh] overflow-y-auto pr-0.5">
                {stageMatchedWords.map((w) => {
                  const ts = THEME.tones[w.tone];
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleReplayWordAudio(w)}
                      className="p-2 rounded-lg bg-[#FAF6EC] hover:bg-[#F2E9D5] border border-[#DDD3BD] flex flex-col items-stretch text-left transition-colors gap-0.5">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-base sm:text-lg font-black text-[#1A2D29] leading-tight">
                          {w.hanzi}
                        </span>
                        <span
                          className="text-[11px] font-bold truncate"
                          style={{color: ts.text}}>
                          {w.pinyin || '—'}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1 text-[10px] leading-snug min-w-0">
                        <span className="shrink-0 px-1 rounded bg-[#E6F3EC] text-[#154C3B] text-[9px] font-extrabold">
                          VI
                        </span>
                        <span
                          className="font-semibold text-[#233E38] truncate"
                          style={{fontFamily: THEME.vietnameseFontFamily}}>
                          {w.vietnamese || '—'}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1 text-[10px] leading-snug min-w-0">
                        <span className="shrink-0 px-1 rounded bg-[#EFE9DA] text-[#4E5F5A] text-[9px] font-extrabold">
                          EN
                        </span>
                        <span className="font-semibold text-[#4E6962] truncate">
                          {w.english || '—'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== GAME OVER (TIME UP) OVERLAY ==================== */}
      {gameState.status === 'GAME_OVER' && (
        <MenuOverlay tone="danger" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFFDF8] text-[#1A2D29] border-2 border-[#D95344] rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl font-black text-[#B3392B] leading-tight">
              Time&apos;s Up!
            </h2>
            <p className="text-sm sm:text-base font-bold text-[#3E5852] text-center">
              {activeCustomDeck ? activeCustomDeck.name : activeDeck.name} ·
              Score: {gameState.score} · Matched {stageMatchedWords.length}{' '}
              words
            </p>

            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                data-testid="start-button"
                onClick={initGame}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#D95344] hover:bg-[#B83E30] text-white font-extrabold text-base shadow-md transition-colors flex items-center justify-center gap-2">
                <RotateCw size={19} />
                <span>TRY AGAIN</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRelaxedMode(true);
                  startRun(
                    gameStateRef.current.level,
                    levelStartScoreRef.current,
                    learningModeRef.current,
                    true,
                  );
                }}
                className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-[#E6EFFC] hover:bg-[#D4E4FA] border border-[#96B9EE] text-[#1B498F] font-bold text-sm transition-colors flex items-center justify-center gap-1.5">
                <Sparkles size={16} />
                <span>Try Relaxed Mode</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleQuitToMenu}
              className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-[#F4EFE0] hover:bg-[#EAE1CA] border border-[#D4C8AE] text-[#1E4640] font-bold text-sm transition-colors flex items-center justify-center gap-1.5">
              <Home size={16} />
              <span>Main Menu</span>
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* ==================== GRAND VICTORY OVERLAY ==================== */}
      {gameState.status === 'VICTORY' && (
        <MenuOverlay tone="victory" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-[#FFFDF8] text-[#1A2D29] border-2 border-[#D48315] rounded-2xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <div className="flex items-center gap-2 text-[#D48315]">
              <Trophy size={28} />
              <h2 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black text-[#1E4640] leading-tight">
                {activeCustomDeck ? 'Deck Cleared!' : 'Hanzi Master!'}
              </h2>
            </div>

            <p className="text-xs sm:text-sm font-bold text-[#3E5852] text-center">
              {activeCustomDeck ? (
                <>
                  Cleared <strong>{activeCustomDeck.name}</strong> (
                  {stageMatchedWords.length} words) · Score:{' '}
                  <span className="text-[#1F7A63] font-black">
                    {gameState.score}
                  </span>
                </>
              ) : (
                <>
                  All {allHskDecks.length} decks cleared! Final Score:{' '}
                  <span className="text-[#1F7A63] font-black">
                    {gameState.score}
                  </span>{' '}
                  · {builtInMasteredCount}/{totalActiveLexiconCount} Words
                  Mastered
                </>
              )}
            </p>

            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                data-testid="start-button"
                onClick={() => {
                  if (activeCustomDeck) {
                    startRun(
                      1,
                      0,
                      learningModeRef.current,
                      relaxedModeRef.current,
                      activeCustomDeck,
                    );
                  } else {
                    resetGame();
                  }
                }}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#1F7A63] hover:bg-[#176350] text-white font-extrabold text-base shadow-md transition-colors flex items-center justify-center gap-2">
                <RotateCw size={19} />
                <span>{activeCustomDeck ? 'NEW DEAL' : 'PLAY AGAIN'}</span>
              </button>
              <button
                type="button"
                onClick={handleQuitToMenu}
                className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-[#F4EFE0] hover:bg-[#EAE1CA] border border-[#D4C8AE] text-[#1E4640] font-bold text-sm transition-colors flex items-center justify-center gap-1.5">
                <Home size={16} />
                <span>Main Menu</span>
              </button>
            </div>

            {stageMatchedWords.length > 0 && (
              <div className="w-full grid grid-cols-2 gap-1.5 max-h-[26dvh] overflow-y-auto pr-0.5">
                {stageMatchedWords.map((w) => {
                  const ts = THEME.tones[w.tone];
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleReplayWordAudio(w)}
                      className="p-2 rounded-lg bg-[#FAF6EC] hover:bg-[#F2E9D5] border border-[#DDD3BD] flex flex-col items-stretch text-left gap-0.5">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-base sm:text-lg font-black text-[#1A2D29] leading-tight">
                          {w.hanzi}
                        </span>
                        <span
                          className="text-[11px] font-bold truncate"
                          style={{color: ts.text}}>
                          {w.pinyin || '—'}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1 text-[10px] leading-snug min-w-0">
                        <span className="shrink-0 px-1 rounded bg-[#E6F3EC] text-[#154C3B] text-[9px] font-extrabold">
                          VI
                        </span>
                        <span
                          className="font-semibold text-[#233E38] truncate"
                          style={{fontFamily: THEME.vietnameseFontFamily}}>
                          {w.vietnamese || '—'}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1 text-[10px] leading-snug min-w-0">
                        <span className="shrink-0 px-1 rounded bg-[#EFE9DA] text-[#4E5F5A] text-[9px] font-extrabold">
                          EN
                        </span>
                        <span className="font-semibold text-[#4E6962] truncate">
                          {w.english || '—'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </MenuOverlay>
      )}
    </div>
  );
}
