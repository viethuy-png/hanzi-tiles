import {gameAudio, shuffle} from './utils/helper';
import {FACTORY_VOCAB_DATASET} from './data/deckFactory';
import {MAINTENANCE_VOCAB_DATASET} from './data/deckMaintenance';
import {OFFICE_VOCAB_DATASET} from './data/deckOffice';
import {SAFETY_VOCAB_DATASET} from './data/deckSafety';
import {WAREHOUSE_QC_VOCAB_DATASET} from './data/deckWarehouseQc';
import {HSK_VOCAB_DATASET, RawVocabEntry} from './vocabHskData';
import {TECH_VOCAB_DATASET} from './vocabTechData';

export type MandarinTone = 1 | 2 | 3 | 4 | 5;
export type LearningMode =
  | 'hanzi-english'
  | 'hanzi-vietnamese'
  | 'pinyin-vietnamese'
  | 'hanzi-pinyin'
  | 'beginner';

export const VALID_LEARNING_MODES: ReadonlySet<LearningMode> = new Set<LearningMode>([
  'hanzi-english',
  'hanzi-vietnamese',
  'pinyin-vietnamese',
  'hanzi-pinyin',
  'beginner',
]);

export function parseLearningMode(
  value: unknown,
  fallback: LearningMode = 'hanzi-english',
): LearningMode {
  if (
    typeof value === 'string' &&
    VALID_LEARNING_MODES.has(value as LearningMode)
  ) {
    return value as LearningMode;
  }
  return fallback;
}

export type RawVerifiedVocabEntry = RawVocabEntry;

export interface VocabItem {
  id: string;
  numericId?: number;
  hsk?: number;
  hanzi: string;
  pinyin: string;
  english: string;
  vietnamese: string;
  tone: MandarinTone;
  deckId: number;
  isImported?: boolean;
}

export interface DeckDefinition {
  stage: number;
  hskLevel: number;
  name: string;
  subtitle: string;
  zhName: string;
  layoutName: string;
  pairCount: number;
  defaultHints: number;
  accentColor: string;
  words: VocabItem[];
}

const FIRST_TONE_1 = new Set(['ā', 'ē', 'ī', 'ō', 'ū', 'ǖ', 'Ā', 'Ē', 'Ī', 'Ō', 'Ū', 'Ǖ']);
const FIRST_TONE_2 = new Set(['á', 'é', 'í', 'ó', 'ú', 'ǘ', 'Á', 'É', 'Í', 'Ó', 'Ú', 'Ǘ']);
const FIRST_TONE_3 = new Set(['ǎ', 'ě', 'ǐ', 'ǒ', 'ǔ', 'ǚ', 'Ǎ', 'Ě', 'Ǐ', 'Ǒ', 'Ǔ', 'Ǚ']);
const FIRST_TONE_4 = new Set(['à', 'è', 'ì', 'ò', 'ù', 'ǜ', 'À', 'È', 'Ì', 'Ò', 'Ù', 'Ǜ']);

/**
 * Calculates the primary Mandarin tone (1-5) from the first syllable's tone
 * diacritic in a Pinyin string (for tone color coding & procedural tone chimes).
 */
export function inferFirstSyllableTone(pinyin: string): MandarinTone {
  const normalized = pinyin.trim().normalize('NFC');
  for (const ch of normalized) {
    if (FIRST_TONE_1.has(ch)) return 1;
    if (FIRST_TONE_2.has(ch)) return 2;
    if (FIRST_TONE_3.has(ch)) return 3;
    if (FIRST_TONE_4.has(ch)) return 4;
  }
  return 5;
}

/**
 * Complete 1,140-word built-in vocabulary dataset across all 13 stages:
 * - Stages 1–4: HSK 1 to HSK 4 (100 unique words each = 400 words)
 * - Stages 5–8: Industrial Electrical, Wastewater Treatment,
 *   Instruments & Testing, Workshop Tools (60 unique words each = 240 words)
 * - Stages 9–13: Factory Floor, M&E Maintenance, Office & Business,
 *   Safety & 5S, Warehouse & Quality (100 unique words each = 500 words)
 */
export const VERIFIED_HSK_DATASET: RawVerifiedVocabEntry[] = [
  ...HSK_VOCAB_DATASET,
  ...TECH_VOCAB_DATASET,
  ...FACTORY_VOCAB_DATASET,
  ...MAINTENANCE_VOCAB_DATASET,
  ...OFFICE_VOCAB_DATASET,
  ...SAFETY_VOCAB_DATASET,
  ...WAREHOUSE_QC_VOCAB_DATASET,
];

function buildDeckWords(
  deckStage: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13,
): VocabItem[] {
  return VERIFIED_HSK_DATASET.filter((entry) => entry.hsk === deckStage).map(
    (entry) => ({
      id: String(entry.id),
      numericId: entry.id,
      hsk: entry.hsk,
      hanzi: entry.hanzi,
      pinyin: entry.pinyin,
      english: entry.en,
      vietnamese: entry.vi,
      tone: inferFirstSyllableTone(entry.pinyin),
      deckId: entry.hsk,
    }),
  );
}

/**
 * 13 full built-in vocabulary decks totaling 1,140 unique Mandarin words:
 * - Stages 1–4: HSK 1–4 (100 words each)
 * - Stages 5–8: Technical & Workshop Decks (60 words each)
 * - Stages 9–13: Practical Workplace Decks (100 words each)
 * Each board draws 16 unmastered-prioritized pairs (32 tiles) with zero duplicates.
 */
export const VOCAB_DECKS: DeckDefinition[] = [
  {
    stage: 1,
    hskLevel: 1,
    name: 'HSK 1',
    subtitle: 'Foundations',
    zhName: '初级词汇',
    layoutName: 'Sunlit Courtyard',
    pairCount: 16,
    defaultHints: 3,
    accentColor: '#1C8560',
    words: buildDeckWords(1),
  },
  {
    stage: 2,
    hskLevel: 2,
    name: 'HSK 2',
    subtitle: 'Daily Life',
    zhName: '基础日常',
    layoutName: 'Porcelain Tea House',
    pairCount: 16,
    defaultHints: 3,
    accentColor: '#D95344',
    words: buildDeckWords(2),
  },
  {
    stage: 3,
    hskLevel: 3,
    name: 'HSK 3',
    subtitle: 'Intermediate',
    zhName: '进阶表达',
    layoutName: 'Jade Courtyard',
    pairCount: 16,
    defaultHints: 2,
    accentColor: '#D48315',
    words: buildDeckWords(3),
  },
  {
    stage: 4,
    hskLevel: 4,
    name: 'HSK 4',
    subtitle: 'Fluency',
    zhName: '流利精通',
    layoutName: 'Grand Lantern Pagoda',
    pairCount: 16,
    defaultHints: 2,
    accentColor: '#2A67C2',
    words: buildDeckWords(4),
  },
  {
    stage: 5,
    hskLevel: 5,
    name: 'Điện Công Nghiệp',
    subtitle: 'Industrial Electrical',
    zhName: '工业电气',
    layoutName: 'Sunlit Courtyard',
    pairCount: 16,
    defaultHints: 3,
    accentColor: '#C96A14',
    words: buildDeckWords(5),
  },
  {
    stage: 6,
    hskLevel: 6,
    name: 'Xử Lý Nước Thải',
    subtitle: 'Wastewater Treatment',
    zhName: '污水处理',
    layoutName: 'Porcelain Tea House',
    pairCount: 16,
    defaultHints: 3,
    accentColor: '#187B8C',
    words: buildDeckWords(6),
  },
  {
    stage: 7,
    hskLevel: 7,
    name: 'Thiết Bị & Đo Lường',
    subtitle: 'Instruments & Testing',
    zhName: '仪器仪表',
    layoutName: 'Jade Courtyard',
    pairCount: 16,
    defaultHints: 2,
    accentColor: '#5B56B5',
    words: buildDeckWords(7),
  },
  {
    stage: 8,
    hskLevel: 8,
    name: 'Dụng Cụ Hay Dùng',
    subtitle: 'Workshop Tools',
    zhName: '常用工具',
    layoutName: 'Grand Lantern Pagoda',
    pairCount: 16,
    defaultHints: 2,
    accentColor: '#A84B31',
    words: buildDeckWords(8),
  },
  {
    stage: 9,
    hskLevel: 9,
    name: 'Trong Xưởng',
    subtitle: 'Factory Floor',
    zhName: '车间生产',
    layoutName: 'Sunlit Courtyard',
    pairCount: 16,
    defaultHints: 3,
    accentColor: '#3C6E91',
    words: buildDeckWords(9),
  },
  {
    stage: 10,
    hskLevel: 10,
    name: 'Bảo Trì Cơ Điện',
    subtitle: 'M&E Maintenance',
    zhName: '机电维修',
    layoutName: 'Porcelain Tea House',
    pairCount: 16,
    defaultHints: 3,
    accentColor: '#6E5A3C',
    words: buildDeckWords(10),
  },
  {
    stage: 11,
    hskLevel: 11,
    name: 'Văn Phòng',
    subtitle: 'Office & Business',
    zhName: '办公商务',
    layoutName: 'Jade Courtyard',
    pairCount: 16,
    defaultHints: 2,
    accentColor: '#2E6F8E',
    words: buildDeckWords(11),
  },
  {
    stage: 12,
    hskLevel: 12,
    name: 'An Toàn & 5S',
    subtitle: 'Safety & 5S',
    zhName: '安全5S',
    layoutName: 'Grand Lantern Pagoda',
    pairCount: 16,
    defaultHints: 2,
    accentColor: '#B84B39',
    words: buildDeckWords(12),
  },
  {
    stage: 13,
    hskLevel: 13,
    name: 'Kho Vận & QC',
    subtitle: 'Warehouse & Quality',
    zhName: '仓储品控',
    layoutName: 'Sunlit Courtyard',
    pairCount: 16,
    defaultHints: 2,
    accentColor: '#5C6F41',
    words: buildDeckWords(13),
  },
];

export const TOTAL_LEXICON_COUNT = VOCAB_DECKS.reduce(
  (sum, deck) => sum + deck.words.length,
  0,
);

/**
 * Returns all built-in decks with any user-imported merged vocabulary appended
 * into their corresponding Stage 1–13 pools (preserving built-in entries first).
 */
export function getMergedVocabDecks(
  mergedWords?: VocabItem[],
): DeckDefinition[] {
  if (!mergedWords || mergedWords.length === 0) {
    return VOCAB_DECKS;
  }
  return VOCAB_DECKS.map((deck) => {
    const extras = mergedWords.filter(
      (w) => (w.hsk ?? w.deckId) === deck.hskLevel,
    );
    if (extras.length === 0) return deck;
    return {
      ...deck,
      words: [...deck.words, ...extras],
    };
  });
}

export function getDeckForStage(
  stage: number,
  mergedWords?: VocabItem[],
): DeckDefinition {
  const clamped = Math.max(1, Math.min(VOCAB_DECKS.length, Math.floor(stage)));
  const baseDeck = VOCAB_DECKS[clamped - 1];
  if (!mergedWords || mergedWords.length === 0) {
    return baseDeck;
  }
  const extras = mergedWords.filter(
    (w) => (w.hsk ?? w.deckId) === baseDeck.hskLevel,
  );
  if (extras.length === 0) {
    return baseDeck;
  }
  return {
    ...baseDeck,
    words: [...baseDeck.words, ...extras],
  };
}

/**
 * Safely returns the active display meaning for a vocabulary word according to
 * the chosen learning mode, with graceful fallback for custom decks that omit
 * optional translation columns.
 */
export function getVocabMeaning(vocab: VocabItem, mode: LearningMode): string {
  if (mode === 'hanzi-vietnamese' || mode === 'pinyin-vietnamese') {
    return vocab.vietnamese || vocab.english || vocab.pinyin || vocab.hanzi;
  }
  return vocab.english || vocab.vietnamese || vocab.pinyin || vocab.hanzi;
}

/**
 * Draws a randomized sample of `pairCount` unique words from `pool`,
 * prioritizing words not yet in `masteredIds` so multi-round play naturally
 * covers all 60 words in an HSK level (or all words in a large custom deck).
 */
export function selectBoardWords(
  pool: VocabItem[],
  pairCount: number,
  masteredIds?: string[],
): VocabItem[] {
  const count = Math.min(pool.length, Math.max(0, pairCount));
  if (count === 0) return [];
  if (!masteredIds || masteredIds.length === 0) {
    return shuffle(pool).slice(0, count);
  }
  const masteredSet = new Set(masteredIds);
  const unmastered = shuffle(pool.filter((w) => !masteredSet.has(w.id)));
  const mastered = shuffle(pool.filter((w) => masteredSet.has(w.id)));
  return [...unmastered, ...mastered].slice(0, count);
}

// ============================================================================
// MANDARIN TONE CHIME & OPTIONAL LOCAL SPEECH PRONUNCIATION
// ============================================================================

const PENTATONIC_SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

/**
 * Plays a procedural acoustic pitch-contour chime reflecting the Mandarin tone
 * strictly via the template's `gameAudio.playTone` (zero raw AudioContext).
 */
export function playMandarinToneChime(tone: MandarinTone): void {
  if (gameAudio.getMuteState()) return;

  switch (tone) {
    case 1:
      // Tone 1: High level (55)
      gameAudio.playTone({
        type: 'triangle',
        freq: 660,
        freqTo: 660,
        dur: 0.2,
        gain: 0.08,
      });
      break;
    case 2:
      // Tone 2: Rising (35)
      gameAudio.playTone({
        type: 'triangle',
        freq: 440,
        freqTo: 680,
        dur: 0.22,
        gain: 0.085,
      });
      break;
    case 3:
      // Tone 3: Dipping (214) - gentle two-part dip & rise
      gameAudio.playTone({
        type: 'triangle',
        freq: 420,
        freqTo: 310,
        dur: 0.13,
        gain: 0.08,
      });
      window.setTimeout(() => {
        if (!gameAudio.getMuteState()) {
          gameAudio.playTone({
            type: 'triangle',
            freq: 315,
            freqTo: 495,
            dur: 0.15,
            gain: 0.075,
          });
        }
      }, 110);
      break;
    case 4:
      // Tone 4: Sharp falling (51)
      gameAudio.playTone({
        type: 'triangle',
        freq: 720,
        freqTo: 340,
        dur: 0.19,
        gain: 0.09,
      });
      break;
    default:
      // Tone 5: Neutral short soft tap
      gameAudio.playTone({
        type: 'sine',
        freq: 510,
        freqTo: 470,
        dur: 0.09,
        gain: 0.06,
      });
      break;
  }
}

/**
 * Plays a rising pentatonic guzheng-inspired harmonic chord scaled by combo count.
 */
export function playMatchComboChord(combo: number): void {
  if (gameAudio.getMuteState()) return;
  const idx = Math.min(PENTATONIC_SCALE.length - 1, Math.max(0, combo - 1));
  const root = PENTATONIC_SCALE[idx];
  const fifth = root * 1.498;
  gameAudio.playTone({
    type: 'triangle',
    freq: root,
    freqTo: root * 1.005,
    dur: 0.24,
    gain: 0.09,
  });
  window.setTimeout(() => {
    if (!gameAudio.getMuteState()) {
      gameAudio.playTone({
        type: 'sine',
        freq: fifth,
        freqTo: fifth,
        dur: 0.28,
        gain: 0.07,
      });
    }
  }, 55);
}

// Hardened browser-local zh-CN Web Speech Synthesis state for Android & mobile
let cachedMandarinVoice: SpeechSynthesisVoice | null = null;
let speechInitialized = false;
let speechUnlocked = false;
let activeUtterance: SpeechSynthesisUtterance | null = null;

function scoreMandarinVoice(voice: SpeechSynthesisVoice): number {
  const lang = (voice.lang || '').toLowerCase().replace(/_/g, '-');
  const name = (voice.name || '').toLowerCase();
  let score = 0;

  if (lang === 'zh-cn' || lang === 'cmn-hans-cn') {
    score += 100;
  } else if (lang.startsWith('zh-hans') || lang === 'zh-sg') {
    score += 80;
  } else if (lang.startsWith('zh') || lang.startsWith('cmn')) {
    score += 60;
  } else {
    return 0;
  }

  // Prefer offline local voices on Android/iOS so TTS works without internet
  if (voice.localService) score += 25;
  if (voice.default) score += 10;
  if (name.includes('putonghua') || name.includes('mandarin') || name.includes('tingting') || name.includes('xiaoxiao')) {
    score += 8;
  }
  return score;
}

function selectBestMandarinVoice(): SpeechSynthesisVoice | null {
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return null;
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return cachedMandarinVoice;

    let best: SpeechSynthesisVoice | null = null;
    let bestScore = 0;
    for (let i = 0; i < voices.length; i++) {
      const s = scoreMandarinVoice(voices[i]);
      if (s > bestScore) {
        bestScore = s;
        best = voices[i];
      }
    }
    if (best) {
      cachedMandarinVoice = best;
    }
    return cachedMandarinVoice;
  } catch {
    return cachedMandarinVoice;
  }
}

/**
 * Unlocks Web Audio + Android Chrome Web Speech API synchronously inside a
 * direct user touch/pointer gesture. Safe to call repeatedly.
 */
export function unlockMandarinSpeech(): void {
  gameAudio.resume();
  try {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      return;
    }
    const synth = window.speechSynthesis;
    selectBestMandarinVoice();
    if (synth.paused) {
      synth.resume();
    }
    if (!speechUnlocked && !synth.speaking && !synth.pending) {
      speechUnlocked = true;
      // Silent zero-volume prime inside the user gesture unlocks Android TTS
      const primer = new SpeechSynthesisUtterance(' ');
      primer.lang = cachedMandarinVoice?.lang || 'zh-CN';
      if (cachedMandarinVoice) primer.voice = cachedMandarinVoice;
      primer.volume = 0;
      primer.rate = 2;
      activeUtterance = primer;
      primer.onend = () => {
        if (activeUtterance === primer) activeUtterance = null;
      };
      primer.onerror = () => {
        if (activeUtterance === primer) activeUtterance = null;
      };
      synth.speak(primer);
    }
  } catch {
    // Ignore on browsers without speechSynthesis
  }
}

/**
 * Pre-loads available zh-CN voices, listens for asynchronous `voiceschanged`
 * on Android Chrome, and registers a one-shot gesture unlocker.
 */
export function initMandarinSpeech(): () => void {
  if (typeof window === 'undefined') return () => {};
  const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;

  const onVoicesChanged = () => {
    selectBestMandarinVoice();
  };

  if (synth) {
    selectBestMandarinVoice();
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', onVoicesChanged);
    } else if (!speechInitialized) {
      synth.onvoiceschanged = onVoicesChanged;
    }
  }
  speechInitialized = true;

  const onFirstGesture = () => {
    unlockMandarinSpeech();
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('touchend', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
  };

  window.addEventListener('pointerdown', onFirstGesture, true);
  window.addEventListener('touchend', onFirstGesture, true);
  window.addEventListener('keydown', onFirstGesture, true);

  return () => {
    if (synth && typeof synth.removeEventListener === 'function') {
      synth.removeEventListener('voiceschanged', onVoicesChanged);
    }
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('touchend', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
  };
}

interface CapacitorTextToSpeechPlugin {
  speak?: (options: {
    text: string;
    lang?: string;
    rate?: number;
    pitch?: number;
    volume?: number;
    category?: string;
  }) => Promise<unknown> | unknown;
  stop?: () => Promise<unknown> | unknown;
}

interface CapacitorRuntimeGlobal {
  isNativePlatform?: () => boolean;
  Plugins?: {
    TextToSpeech?: CapacitorTextToSpeechPlugin;
  };
}

/**
 * Layer 2 (Web Speech API Fallback): synchronous browser-local zh-CN speech
 * synthesis hardened for Android Chrome & mobile browsers (best zh-CN -> zh
 * voice selection, resume-if-paused fix, cancel stale queue, and GC retention).
 */
function fallbackWebSpeech(text: string): void {
  try {
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      const synth = window.speechSynthesis;
      const voice = cachedMandarinVoice ?? selectBestMandarinVoice();
      speechUnlocked = true;

      // Cancel stale queued speech & clear Android Chrome paused lock synchronously
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
      if (synth.paused) {
        synth.resume();
      }

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = voice?.lang || 'zh-CN';
      if (voice) {
        utter.voice = voice;
      }
      utter.rate = 0.9;
      utter.pitch = 1.0;
      utter.volume = 0.95;

      // Retain strong module reference so mobile Chrome GC never truncates audio mid-word
      activeUtterance = utter;
      utter.onend = () => {
        if (activeUtterance === utter) activeUtterance = null;
      };
      utter.onerror = () => {
        if (activeUtterance === utter) activeUtterance = null;
      };

      synth.speak(utter);
      if (synth.paused) {
        synth.resume();
      }
    }
  } catch {
    // Gracefully ignore in environments without local speech synthesis
  }
}

/**
 * Dual-Layer Offline Mandarin Pronunciation Engine:
 * - Layer 1 (Android APK Capacitor Native TTS): detects Capacitor native runtime
 *   and `Capacitor.Plugins.TextToSpeech` at runtime (zero static import needed),
 *   automatically falling back to Web Speech if unavailable or if native TTS rejects.
 * - Layer 2 (Web Speech API Fallback): synchronous `window.speechSynthesis`
 *   with `zh-CN` -> `zh` voice selection and mobile gesture/GC hardening.
 */
export function speakMandarinLocal(hanzi: string, enabled: boolean): void {
  gameAudio.resume();
  if (!enabled || gameAudio.getMuteState()) return;
  const text = hanzi.trim();
  if (!text) return;

  // Layer 1: Android APK / Capacitor Native TTS plugin (runtime-detected)
  try {
    const cap =
      typeof window !== 'undefined'
        ? (window as unknown as {Capacitor?: CapacitorRuntimeGlobal}).Capacitor
        : undefined;
    const isNative = Boolean(cap?.isNativePlatform?.());
    const nativeTts = isNative ? cap?.Plugins?.TextToSpeech : undefined;
    if (nativeTts && typeof nativeTts.speak === 'function') {
      const maybePromise = nativeTts.speak({
        text,
        lang: 'zh-CN',
        rate: 0.9,
        pitch: 1.0,
        volume: 1.0,
        category: 'ambient',
      });
      if (
        maybePromise &&
        typeof (maybePromise as Promise<unknown>).catch === 'function'
      ) {
        (maybePromise as Promise<unknown>).catch(() => {
          fallbackWebSpeech(text);
        });
      }
      return;
    }
  } catch {
    // Fall through cleanly to Layer 2 Web Speech API
  }

  // Layer 2: Browser-local Web Speech API fallback
  fallbackWebSpeech(text);
}

// ============================================================================
// LOCAL MASTERY PERSISTENCE (100% offline localStorage)
// ============================================================================

const STORAGE_KEY = 'hanzi_tiles_local_progress_v3';

export interface LocalProgress {
  masteredIds: string[];
  highScore: number;
  bestTimes: Record<number, number>;
  highestUnlockedStage: number;
  dailyStreak: number;
  lastPlayedDate: string;
}

const DEFAULT_PROGRESS: LocalProgress = {
  masteredIds: [],
  highScore: 0,
  bestTimes: {},
  highestUnlockedStage: 1,
  dailyStreak: 1,
  lastPlayedDate: '',
};

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function loadLocalProgress(): LocalProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {...DEFAULT_PROGRESS, lastPlayedDate: todayKey()};
    const parsed = JSON.parse(raw) as Partial<LocalProgress>;
    return {
      masteredIds: Array.isArray(parsed.masteredIds) ? parsed.masteredIds : [],
      highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
      bestTimes:
        parsed.bestTimes && typeof parsed.bestTimes === 'object'
          ? parsed.bestTimes
          : {},
      highestUnlockedStage:
        typeof parsed.highestUnlockedStage === 'number'
          ? Math.max(1, Math.min(VOCAB_DECKS.length, parsed.highestUnlockedStage))
          : 1,
      dailyStreak:
        typeof parsed.dailyStreak === 'number'
          ? Math.max(1, parsed.dailyStreak)
          : 1,
      lastPlayedDate:
        typeof parsed.lastPlayedDate === 'string'
          ? parsed.lastPlayedDate
          : todayKey(),
    };
  } catch {
    return {...DEFAULT_PROGRESS, lastPlayedDate: todayKey()};
  }
}

export function saveLocalProgress(progress: LocalProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}
