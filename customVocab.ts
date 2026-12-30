import {MandarinTone, VERIFIED_HSK_DATASET, VocabItem} from './hanziData';

export interface CustomDeck {
  id: string;
  name: string;
  createdAt: number;
  words: VocabItem[];
  missingVietnameseCount: number;
  missingEnglishCount: number;
  missingPinyinCount: number;
}

export interface ParseImportResult {
  ok: boolean;
  deck?: CustomDeck;
  error?: string;
  importedCount: number;
  skippedDuplicates: number;
  skippedInvalid: number;
  warnings: string[];
}

const CUSTOM_DECKS_STORAGE_KEY = 'hanzi_tiles_custom_decks_v1';
const MERGED_VOCAB_STORAGE_KEY = 'hanzi_tiles_merged_vocab_v1';
const MAX_SAVED_CUSTOM_DECKS = 10;

export type StageDeckNumber =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13;

const ALL_DECK_NUMBERS: StageDeckNumber[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
];

function createEmptyDeckCounts(): Record<StageDeckNumber, number> {
  return {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    6: 0,
    7: 0,
    8: 0,
    9: 0,
    10: 0,
    11: 0,
    12: 0,
    13: 0,
  };
}

export interface MergeJsonResult {
  ok: boolean;
  addedWords: VocabItem[];
  mergedTotal: VocabItem[];
  addedCount: number;
  skippedDuplicates: number;
  skippedInvalid: number;
  addedByHsk: Record<StageDeckNumber, number>;
  message: string;
  error?: string;
}

// ============================================================================
// MANDARIN TONE INFERENCE FROM PINYIN DIACRITICS OR NUMERIC SUFFIXES
// ============================================================================

const TONE_1_CHARS = new Set(['ā', 'ē', 'ī', 'ō', 'ū', 'ǖ', 'Ā', 'Ē', 'Ī', 'Ō', 'Ū', 'Ǖ']);
const TONE_2_CHARS = new Set(['á', 'é', 'í', 'ó', 'ú', 'ǘ', 'Á', 'É', 'Í', 'Ó', 'Ú', 'Ǘ']);
const TONE_3_CHARS = new Set(['ǎ', 'ě', 'ǐ', 'ǒ', 'ǔ', 'ǚ', 'Ǎ', 'Ě', 'Ǐ', 'Ǒ', 'Ǔ', 'Ǚ']);
const TONE_4_CHARS = new Set(['à', 'è', 'ì', 'ò', 'ù', 'ǜ', 'À', 'È', 'Ì', 'Ò', 'Ù', 'Ǜ']);

/**
 * Infers the primary Mandarin tone (1-5) from Pinyin tone diacritics (e.g. "píngguǒ" -> 2)
 * or numeric tone suffixes (e.g. "ni3 hao3" -> 3, "ma1" -> 1). Defaults to 5 (neutral).
 */
export function inferToneFromPinyin(pinyin: string): MandarinTone {
  const normalized = pinyin.trim().normalize('NFC');
  if (!normalized) return 5;

  // Scan the first tone-bearing diacritic in reading order
  for (const ch of normalized) {
    if (TONE_1_CHARS.has(ch)) return 1;
    if (TONE_2_CHARS.has(ch)) return 2;
    if (TONE_3_CHARS.has(ch)) return 3;
    if (TONE_4_CHARS.has(ch)) return 4;
  }

  // Fallback: numeric tone marker after a syllable (e.g. "ma1", "lv3", "hao3")
  const numMatch = normalized.match(/[a-zA-ZüÜvV]([1-5])/);
  if (numMatch) {
    const t = Number(numMatch[1]);
    if (t >= 1 && t <= 5) return t as MandarinTone;
  }

  return 5;
}

function parseExplicitTone(raw: unknown): MandarinTone | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const r = Math.round(raw);
    if (r >= 1 && r <= 5) return r as MandarinTone;
    return null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (/^[1-5]$/.test(trimmed)) {
      return Number(trimmed) as MandarinTone;
    }
    const m = trimmed.match(/tone\s*([1-5])/i);
    if (m) return Number(m[1]) as MandarinTone;
  }
  return null;
}

// ============================================================================
// FLEXIBLE KEY ALIASES FOR JSON OBJECTS & CSV HEADERS
// ============================================================================

const HANZI_KEYS = new Set([
  'hanzi',
  'chinese',
  'zh',
  'zhcn',
  'character',
  'characters',
  'char',
  'word',
  'term',
  'simplified',
  '汉字',
  '中文',
  '词语',
]);

const PINYIN_KEYS = new Set([
  'pinyin',
  'py',
  'pronunciation',
  'reading',
  'phonetic',
  '拼音',
]);

const ENGLISH_KEYS = new Set([
  'english',
  'en',
  'eng',
  'meaning',
  'translation',
  'definition',
  'def',
  'gloss',
  '英文',
  '英语',
]);

const VIETNAMESE_KEYS = new Set([
  'vietnamese',
  'vi',
  'vn',
  'viet',
  'nghia',
  'tiengviet',
  'vietnam',
  '越南语',
]);

const TONE_KEYS = new Set(['tone', 'tones', 't', '声调']);
const HSK_KEYS = new Set(['hsk', 'hsklevel', 'level', 'stage', 'grade', '等级']);
const ID_KEYS = new Set(['id', 'wordid', 'numericid']);

function normalizeKey(k: string): string {
  return k.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

type FieldRole =
  | 'hanzi'
  | 'pinyin'
  | 'english'
  | 'vietnamese'
  | 'tone'
  | 'hsk'
  | 'id';

function classifyKey(rawKey: string): FieldRole | null {
  const k = normalizeKey(rawKey);
  if (HANZI_KEYS.has(k)) return 'hanzi';
  if (PINYIN_KEYS.has(k)) return 'pinyin';
  if (ENGLISH_KEYS.has(k)) return 'english';
  if (VIETNAMESE_KEYS.has(k)) return 'vietnamese';
  if (TONE_KEYS.has(k)) return 'tone';
  if (HSK_KEYS.has(k)) return 'hsk';
  if (ID_KEYS.has(k)) return 'id';
  return null;
}

interface RawRow {
  id?: unknown;
  hsk?: unknown;
  hanzi?: string;
  pinyin?: string;
  english?: string;
  vietnamese?: string;
  tone?: unknown;
}

function asCleanString(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return '';
}

function extractRawRowFromObject(obj: Record<string, unknown>): RawRow {
  const row: RawRow = {};
  for (const [k, v] of Object.entries(obj)) {
    const role = classifyKey(k);
    if (!role) continue;
    if (role === 'tone') {
      if (row.tone === undefined) row.tone = v;
    } else if (role === 'hsk') {
      if (row.hsk === undefined) row.hsk = v;
    } else if (role === 'id') {
      if (row.id === undefined) row.id = v;
    } else {
      const str = asCleanString(v);
      if (str && !row[role]) {
        row[role] = str;
      }
    }
  }
  return row;
}

function normalizeHskLevel(
  raw: unknown,
  fallback: StageDeckNumber = 1,
): StageDeckNumber {
  let num = NaN;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    num = Math.round(raw);
  } else if (typeof raw === 'string') {
    const m = raw.trim().match(/\d+/);
    if (m) {
      num = parseInt(m[0], 10);
    }
  }
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(13, num)) as StageDeckNumber;
}

function parseOptionalNumericId(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw;
  }
  if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
    const n = Number(raw.trim());
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

// ============================================================================
// ROBUST RFC-4180 CSV PARSER (UTF-8, QUOTED COMMAS, ESCAPED QUOTES, CRLF/LF)
// ============================================================================

function detectDelimiter(text: string): string {
  // Inspect first non-empty line outside quotes
  let inQuotes = false;
  let commas = 0;
  let tabs = 0;
  let semicolons = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === '\n' || ch === '\r') {
        if (commas + tabs + semicolons > 0) break;
      } else if (ch === ',') {
        commas++;
      } else if (ch === '\t') {
        tabs++;
      } else if (ch === ';') {
        semicolons++;
      }
    }
  }
  if (commas >= tabs && commas >= semicolons) return ',';
  if (tabs >= semicolons) return '\t';
  return ';';
}

function parseCsvMatrix(text: string): string[][] {
  const delim = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function parseCsvRows(text: string): RawRow[] {
  const matrix = parseCsvMatrix(text);
  if (matrix.length === 0) return [];

  const firstRow = matrix[0];
  const headerRoles = firstRow.map((cell) => classifyKey(cell));
  const matchedHeaders = headerRoles.filter((r) => r !== null).length;
  const hasHeaderRow =
    matchedHeaders >= 2 ||
    (matchedHeaders === 1 && headerRoles[0] === 'hanzi');

  const dataRows = hasHeaderRow ? matrix.slice(1) : matrix;
  const parsed: RawRow[] = [];

  for (const cols of dataRows) {
    if (cols.every((c) => !c)) continue;
    const raw: RawRow = {};
    if (hasHeaderRow) {
      for (let i = 0; i < cols.length; i++) {
        const role = headerRoles[i];
        if (!role) continue;
        const val = cols[i].trim();
        if (!val) continue;
        if (role === 'tone') {
          raw.tone = val;
        } else if (role === 'hsk') {
          raw.hsk = val;
        } else if (role === 'id') {
          raw.id = val;
        } else if (!raw[role]) {
          raw[role] = val;
        }
      }
    } else {
      // Fallback positional columns: hanzi, pinyin, english, vietnamese, tone?
      raw.hanzi = cols[0]?.trim() ?? '';
      raw.pinyin = cols[1]?.trim() ?? '';
      raw.english = cols[2]?.trim() ?? '';
      raw.vietnamese = cols[3]?.trim() ?? '';
      raw.tone = cols[4]?.trim();
    }
    parsed.push(raw);
  }

  return parsed;
}

// ============================================================================
// UNIFIED JSON + CSV IMPORT ENTRYPOINT
// ============================================================================

function cleanDeckNameFromFile(fileName?: string): string {
  if (!fileName) return 'Custom Deck';
  const stripped = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return stripped.slice(0, 32) || 'Custom Deck';
}

export function parseCustomVocabText(
  rawText: string,
  fileName?: string,
  customDeckName?: string,
): ParseImportResult {
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return {
      ok: false,
      error: 'The selected file is empty. Please choose a JSON or CSV vocabulary file.',
      importedCount: 0,
      skippedDuplicates: 0,
      skippedInvalid: 0,
      warnings: [],
    };
  }

  const lowerName = (fileName ?? '').toLowerCase();
  const looksLikeJson =
    lowerName.endsWith('.json') ||
    cleaned.startsWith('[') ||
    cleaned.startsWith('{');

  let rawRows: RawRow[] = [];
  let embeddedName = '';

  if (looksLikeJson) {
    try {
      const parsedJson = JSON.parse(cleaned) as unknown;
      let items: unknown[] | null = null;
      if (Array.isArray(parsedJson)) {
        items = parsedJson;
      } else if (parsedJson && typeof parsedJson === 'object') {
        const obj = parsedJson as Record<string, unknown>;
        const candidateName = obj.name ?? obj.title ?? obj.deckName;
        if (typeof candidateName === 'string' && candidateName.trim()) {
          embeddedName = candidateName.trim().slice(0, 32);
        }
        const arrCandidate =
          obj.words ?? obj.items ?? obj.vocabulary ?? obj.data ?? obj.list;
        if (Array.isArray(arrCandidate)) {
          items = arrCandidate;
        }
      }

      if (!items) {
        return {
          ok: false,
          error:
            'JSON must be an array of word objects or an object with a "words" / "items" array.',
          importedCount: 0,
          skippedDuplicates: 0,
          skippedInvalid: 0,
          warnings: [],
        };
      }

      rawRows = items.map((entry) => {
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
          return extractRawRowFromObject(entry as Record<string, unknown>);
        }
        if (Array.isArray(entry)) {
          return {
            hanzi: asCleanString(entry[0]),
            pinyin: asCleanString(entry[1]),
            english: asCleanString(entry[2]),
            vietnamese: asCleanString(entry[3]),
            tone: entry[4],
          };
        }
        return {};
      });
    } catch {
      return {
        ok: false,
        error:
          'Invalid JSON syntax. Please check commas, quotes, and brackets.',
        importedCount: 0,
        skippedDuplicates: 0,
        skippedInvalid: 0,
        warnings: [],
      };
    }
  } else {
    rawRows = parseCsvRows(cleaned);
  }

  const deckIdStamp = Date.now();
  const seenHanzi = new Set<string>();
  const words: VocabItem[] = [];
  let skippedDuplicates = 0;
  let skippedInvalid = 0;
  let missingVietnameseCount = 0;
  let missingEnglishCount = 0;
  let missingPinyinCount = 0;

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    const hanzi = (r.hanzi ?? '').trim();
    if (!hanzi) {
      skippedInvalid++;
      continue;
    }
    if (seenHanzi.has(hanzi)) {
      skippedDuplicates++;
      continue;
    }
    seenHanzi.add(hanzi);

    const pinyin = (r.pinyin ?? '').trim();
    const english = (r.english ?? '').trim();
    const vietnamese = (r.vietnamese ?? '').trim();
    const tone = parseExplicitTone(r.tone) ?? inferToneFromPinyin(pinyin);

    if (!vietnamese) missingVietnameseCount++;
    if (!english) missingEnglishCount++;
    if (!pinyin) missingPinyinCount++;

    words.push({
      id: `custom_${deckIdStamp}_${words.length}_${hanzi}`,
      hanzi,
      pinyin,
      english,
      vietnamese,
      tone,
      deckId: 99,
    });
  }

  if (words.length < 2) {
    return {
      ok: false,
      error:
        words.length === 0
          ? 'No valid vocabulary rows found. Ensure each entry includes a "hanzi" (or Chinese word) field.'
          : 'At least 2 unique words are required to generate a tile-matching board.',
      importedCount: words.length,
      skippedDuplicates,
      skippedInvalid,
      warnings: [],
    };
  }

  const warnings: string[] = [];
  if (missingVietnameseCount > 0) {
    warnings.push(
      missingVietnameseCount === words.length
        ? 'No Vietnamese translations found — 字↔EN, 字↔PY, and Pair are ready; 字↔VI will fall back to English/Pinyin.'
        : `${missingVietnameseCount} word(s) missing Vietnamese — 字↔VI will fall back to English/Pinyin for those tiles.`,
    );
  }
  if (missingEnglishCount > 0) {
    warnings.push(
      missingEnglishCount === words.length
        ? 'No English translations found — 字↔VI, 字↔PY, and Pair are ready; 字↔EN will fall back to Vietnamese/Pinyin.'
        : `${missingEnglishCount} word(s) missing English — fallback text will be shown in 字↔EN.`,
    );
  }
  if (missingPinyinCount > 0) {
    warnings.push(
      `${missingPinyinCount} word(s) missing Pinyin — neutral tone assigned unless provided.`,
    );
  }

  const finalName =
    (customDeckName ?? '').trim().slice(0, 32) ||
    embeddedName ||
    cleanDeckNameFromFile(fileName);

  const deck: CustomDeck = {
    id: `cdeck_${deckIdStamp}_${Math.random().toString(36).slice(2, 6)}`,
    name: finalName,
    createdAt: deckIdStamp,
    words,
    missingVietnameseCount,
    missingEnglishCount,
    missingPinyinCount,
  };

  return {
    ok: true,
    deck,
    importedCount: words.length,
    skippedDuplicates,
    skippedInvalid,
    warnings,
  };
}

// ============================================================================
// LOCAL STORAGE PERSISTENCE FOR CUSTOM DECKS (100% OFFLINE)
// ============================================================================

export function loadCustomDecks(): CustomDeck[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_DECKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (d): d is CustomDeck =>
        Boolean(d) &&
        typeof d === 'object' &&
        typeof (d as CustomDeck).id === 'string' &&
        typeof (d as CustomDeck).name === 'string' &&
        Array.isArray((d as CustomDeck).words) &&
        (d as CustomDeck).words.length >= 2,
    );
  } catch {
    return [];
  }
}

export function saveCustomDecks(decks: CustomDeck[]): void {
  try {
    const trimmed = decks.slice(0, MAX_SAVED_CUSTOM_DECKS);
    window.localStorage.setItem(
      CUSTOM_DECKS_STORAGE_KEY,
      JSON.stringify(trimmed),
    );
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

// ============================================================================
// MERGED HSK 1-4 VOCABULARY JSON IMPORTER & LOCALSTORAGE PERSISTENCE
// ============================================================================

const BUILTIN_HANZI_SET = new Set(
  VERIFIED_HSK_DATASET.map((entry) => entry.hanzi.trim()),
);

/**
 * Parses a local JSON vocabulary file (`[{"id", "hsk", "hanzi", "pinyin", "vi", "en"}]`
 * or wrapped `{ "words": [...] }` / `{ "items": [...] }`), deduplicates strictly by
 * trimmed `hanzi` against both the built-in 1,140-word dataset and existing merged
 * words, and returns the merged pool ready to save to `localStorage`.
 */
export function parseAndMergeVocabJson(
  rawText: string,
  existingMergedWords: VocabItem[],
  defaultStage: StageDeckNumber = 1,
): MergeJsonResult {
  const emptyCounts = createEmptyDeckCounts();
  const cleaned = rawText.replace(/^\uFEFF/, '').trim();
  if (!cleaned) {
    return {
      ok: false,
      addedWords: [],
      mergedTotal: existingMergedWords,
      addedCount: 0,
      skippedDuplicates: 0,
      skippedInvalid: 0,
      addedByHsk: emptyCounts,
      message: '',
      error: 'The selected JSON file is empty.',
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    return {
      ok: false,
      addedWords: [],
      mergedTotal: existingMergedWords,
      addedCount: 0,
      skippedDuplicates: 0,
      skippedInvalid: 0,
      addedByHsk: emptyCounts,
      message: '',
      error:
        'Invalid JSON format. Please check brackets, quotes, and trailing commas.',
    };
  }

  let items: unknown[] | null = null;
  if (Array.isArray(parsedJson)) {
    items = parsedJson;
  } else if (parsedJson && typeof parsedJson === 'object') {
    const obj = parsedJson as Record<string, unknown>;
    const candidate =
      obj.words ?? obj.items ?? obj.vocabulary ?? obj.data ?? obj.list;
    if (Array.isArray(candidate)) {
      items = candidate;
    }
  }

  if (!items) {
    return {
      ok: false,
      addedWords: [],
      mergedTotal: existingMergedWords,
      addedCount: 0,
      skippedDuplicates: 0,
      skippedInvalid: 0,
      addedByHsk: emptyCounts,
      message: '',
      error:
        'JSON must be an array of objects like [{"id":101,"hsk":1,"hanzi":"...","pinyin":"...","vi":"...","en":"..."}] or {"words":[...]}.',
    };
  }

  if (items.length === 0) {
    return {
      ok: false,
      addedWords: [],
      mergedTotal: existingMergedWords,
      addedCount: 0,
      skippedDuplicates: 0,
      skippedInvalid: 0,
      addedByHsk: emptyCounts,
      message: '',
      error: 'The JSON list contains 0 entries.',
    };
  }

  // Deduplicate strictly by trimmed hanzi against built-in + previously merged + within-file
  const seenHanzi = new Set<string>(BUILTIN_HANZI_SET);
  for (const w of existingMergedWords) {
    const h = w.hanzi.trim();
    if (h) seenHanzi.add(h);
  }

  const addedWords: VocabItem[] = [];
  const addedByHsk = createEmptyDeckCounts();
  let skippedDuplicates = 0;
  let skippedInvalid = 0;

  for (let i = 0; i < items.length; i++) {
    const entry = items[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      skippedInvalid++;
      continue;
    }

    const row = extractRawRowFromObject(entry as Record<string, unknown>);
    const hanzi = (row.hanzi ?? '').trim();
    const pinyin = (row.pinyin ?? '').trim();
    const vietnamese = (row.vietnamese ?? '').trim();
    const english = (row.english ?? '').trim();

    // Require non-empty hanzi and at least one reading/meaning field
    if (!hanzi || (!pinyin && !vietnamese && !english)) {
      skippedInvalid++;
      continue;
    }

    if (seenHanzi.has(hanzi)) {
      skippedDuplicates++;
      continue;
    }
    seenHanzi.add(hanzi);

    const hsk = normalizeHskLevel(row.hsk, defaultStage);
    const numericId = parseOptionalNumericId(row.id);
    const tone = parseExplicitTone(row.tone) ?? inferToneFromPinyin(pinyin);

    addedWords.push({
      id: `merged_${hanzi}`,
      numericId,
      hsk,
      hanzi,
      pinyin,
      english,
      vietnamese,
      tone,
      deckId: hsk,
      isImported: true,
    });
    addedByHsk[hsk]++;
  }

  if (addedWords.length === 0) {
    if (skippedDuplicates > 0) {
      const invalidPart =
        skippedInvalid > 0 ? ` · ${skippedInvalid} invalid skipped` : '';
      return {
        ok: true,
        addedWords: [],
        mergedTotal: existingMergedWords,
        addedCount: 0,
        skippedDuplicates,
        skippedInvalid,
        addedByHsk,
        message: `All words already exist in vocabulary (0 added · ${skippedDuplicates} duplicate hanzi skipped${invalidPart})`,
      };
    }
    return {
      ok: false,
      addedWords: [],
      mergedTotal: existingMergedWords,
      addedCount: 0,
      skippedDuplicates: 0,
      skippedInvalid,
      addedByHsk,
      message: '',
      error:
        'No valid words found. Each item needs a non-empty "hanzi" and at least one of "pinyin", "vi", or "en".',
    };
  }

  const mergedTotal = [...existingMergedWords, ...addedWords];
  const levelParts: string[] = [];
  ALL_DECK_NUMBERS.forEach((lvl) => {
    if (addedByHsk[lvl] > 0) {
      const label = lvl <= 4 ? `HSK ${lvl}` : `Deck ${lvl}`;
      levelParts.push(`${label}: +${addedByHsk[lvl]}`);
    }
  });
  const detailParts: string[] = [];
  if (levelParts.length > 0) detailParts.push(levelParts.join(', '));
  if (skippedDuplicates > 0) {
    detailParts.push(
      `${skippedDuplicates} duplicate hanzi skipped`,
    );
  }
  if (skippedInvalid > 0) {
    detailParts.push(`${skippedInvalid} invalid skipped`);
  }

  const message = `Added ${addedWords.length} word${addedWords.length === 1 ? '' : 's'}${detailParts.length > 0 ? ` (${detailParts.join(' · ')})` : ''}`;

  return {
    ok: true,
    addedWords,
    mergedTotal,
    addedCount: addedWords.length,
    skippedDuplicates,
    skippedInvalid,
    addedByHsk,
    message,
  };
}

export function loadMergedVocab(): VocabItem[] {
  try {
    const raw = window.localStorage.getItem(MERGED_VOCAB_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    const seenHanzi = new Set<string>(BUILTIN_HANZI_SET);
    const valid: VocabItem[] = [];

    for (const item of parsed) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;
      const hanzi = asCleanString(obj.hanzi);
      const pinyin = asCleanString(obj.pinyin);
      const english = asCleanString(obj.english ?? obj.en);
      const vietnamese = asCleanString(obj.vietnamese ?? obj.vi);
      if (!hanzi || (!pinyin && !english && !vietnamese)) continue;
      if (seenHanzi.has(hanzi)) continue;
      seenHanzi.add(hanzi);

      const hsk = normalizeHskLevel(obj.hsk ?? obj.deckId);
      const numericId = parseOptionalNumericId(obj.numericId ?? obj.id);
      const tone = parseExplicitTone(obj.tone) ?? inferToneFromPinyin(pinyin);

      valid.push({
        id: `merged_${hanzi}`,
        numericId,
        hsk,
        hanzi,
        pinyin,
        english,
        vietnamese,
        tone,
        deckId: hsk,
        isImported: true,
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveMergedVocab(words: VocabItem[]): void {
  try {
    if (words.length === 0) {
      window.localStorage.removeItem(MERGED_VOCAB_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      MERGED_VOCAB_STORAGE_KEY,
      JSON.stringify(words),
    );
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function clearMergedVocabStorage(): void {
  try {
    window.localStorage.removeItem(MERGED_VOCAB_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

// ============================================================================
// 100% OFFLINE LOCAL SAMPLE DOWNLOADS (Blob + ObjectURL)
// ============================================================================

const SAMPLE_WORDS = [
  {hanzi: '苹果', pinyin: 'píngguǒ', english: 'Apple', vietnamese: 'quả táo', tone: 2},
  {hanzi: '牛奶', pinyin: 'niúnǎi', english: 'Milk', vietnamese: 'sữa bò', tone: 2},
  {hanzi: '杯子', pinyin: 'bēizi', english: 'Cup', vietnamese: 'cái cốc', tone: 1},
  {hanzi: '米饭', pinyin: 'mǐfàn', english: 'Rice', vietnamese: 'cơm', tone: 3},
  {hanzi: '咖啡', pinyin: 'kāfēi', english: 'Coffee', vietnamese: 'cà phê', tone: 1},
  {hanzi: '老师', pinyin: 'lǎoshī', english: 'Teacher', vietnamese: 'giáo viên', tone: 3},
  {hanzi: '学校', pinyin: 'xuéxiào', english: 'School', vietnamese: 'trường học', tone: 2},
  {hanzi: '朋友', pinyin: 'péngyou', english: 'Friend', vietnamese: 'bạn bè', tone: 2},
];

export function downloadSampleVocabFile(format: 'json' | 'csv'): void {
  try {
    let content = '';
    let mime = 'text/plain;charset=utf-8';
    let filename = 'hanzi_tiles_sample.csv';

    if (format === 'json') {
      content = JSON.stringify(
        {
          name: 'Sample Mandarin Deck',
          words: SAMPLE_WORDS,
        },
        null,
        2,
      );
      mime = 'application/json;charset=utf-8';
      filename = 'hanzi_tiles_sample.json';
    } else {
      const header = 'hanzi,pinyin,english,vietnamese,tone';
      const rows = SAMPLE_WORDS.map(
        (w) =>
          `${w.hanzi},${w.pinyin},"${w.english}","${w.vietnamese}",${w.tone}`,
      );
      content = '\uFEFF' + [header, ...rows].join('\r\n');
      mime = 'text/csv;charset=utf-8';
      filename = 'hanzi_tiles_sample.csv';
    }

    const blob = new Blob([content], {type: mime});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch {
    // Ignore in restricted environments
  }
}
