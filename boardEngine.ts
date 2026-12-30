import {LearningMode, selectBoardWords, VocabItem} from './hanziData';
import {shuffle} from './utils/helper';

export interface BlueprintSlot {
  slotIndex: number;
  gx: number; // Half-tile integer units (each tile is 2x2 units)
  gy: number;
  z: number; // Layer index (0 = bottom)
}

export type TileFaceKind = 'hanzi' | 'english' | 'vietnamese' | 'pinyin' | 'both';
export type BoardOrientation = 'landscape' | 'portrait';

export interface BoardTile {
  id: string;
  slotIndex: number;
  gx: number;
  gy: number;
  z: number;
  vocab: VocabItem;
  face: TileFaceKind;
  removed: boolean;
  // Visual animation state (updated smoothly in RAF loop)
  lift: number;
  shakeTimer: number;
  hintPulse: number;
  spawnDelay: number;
  spawnProgress: number;
}

export interface BoardLayoutMetrics {
  tileW: number;
  tileH: number;
  offsetX: number;
  offsetY: number;
  originX: number;
  originY: number;
  minGx: number;
  minGy: number;
}

export interface TileScreenRect {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

// ============================================================================
// 4 DISTINCT, ESCALATING 32-TILE (16-PAIR) HSK 1-4 PORCELAIN FORMATIONS
// + CUSTOM DECK PRESETS FOR 12..30 PAIRS
// ============================================================================

function buildSlots(coords: Array<[number, number, number]>): BlueprintSlot[] {
  return coords.map(([gx, gy, z], slotIndex) => ({slotIndex, gx, gy, z}));
}

/**
 * Returns a distinct, escalating 32-tile (16-pair) layered porcelain formation
 * for built-in stages 1–13 (cycling Stages 5–13 smoothly across the 4 formations),
 * adapting cleanly to landscape (wide) or portrait (4-column tall mobile)
 * viewports so every tile stays large, crisp, and comfortably tappable while
 * preserving Mahjong left/right edge-free solitaire rules and guaranteed
 * reverse-peel solvability.
 */
export function getStageBlueprint(
  stage: number,
  orientation: BoardOrientation = 'landscape',
): BlueprintSlot[] {
  const s = ((Math.max(1, Math.floor(stage)) - 1) % 4) + 1;
  const coords: Array<[number, number, number]> = [];

  if (orientation === 'portrait') {
    if (s === 1) {
      // HSK 1 Portrait: Sunlit Courtyard — 4x6 base (24) + 2x4 L1 (8) = 32 tiles
      for (const gx of [0, 2, 4, 6]) {
        for (const gy of [0, 2, 4, 6, 8, 10]) {
          coords.push([gx, gy, 0]);
        }
      }
      for (const gx of [2, 4]) {
        for (const gy of [2, 4, 6, 8]) {
          coords.push([gx, gy, 1]);
        }
      }
    } else if (s === 2) {
      // HSK 2 Portrait: Porcelain Tea House — 4x5 base (20) + 2x4 L1 (8) + 2x2 L2 (4) = 32 tiles
      for (const gx of [0, 2, 4, 6]) {
        for (const gy of [0, 2, 4, 6, 8]) {
          coords.push([gx, gy, 0]);
        }
      }
      for (const gx of [2, 4]) {
        for (const gy of [1, 3, 5, 7]) {
          coords.push([gx, gy, 1]);
        }
      }
      for (const gx of [2, 4]) {
        for (const gy of [3, 5]) {
          coords.push([gx, gy, 2]);
        }
      }
    } else if (s === 3) {
      // HSK 3 Portrait: Jade Courtyard — octagonal 4-col base (20) + twin galleries L1 (8) + crowns L2 (4) = 32 tiles
      for (const gx of [2, 4]) {
        coords.push([gx, 0, 0], [gx, 10, 0]);
      }
      for (const gx of [0, 2, 4, 6]) {
        for (const gy of [2, 4, 6, 8]) {
          coords.push([gx, gy, 0]);
        }
      }
      for (const gx of [2, 4]) {
        for (const gy of [1, 3, 7, 9]) {
          coords.push([gx, gy, 1]);
        }
      }
      for (const gx of [2, 4]) {
        coords.push([gx, 2, 2], [gx, 8, 2]);
      }
    } else {
      // HSK 4 Portrait: Grand Lantern Pagoda — 4-layer spire: 18 base + 8 L1 + 4 L2 + 2 L3 = 32 tiles
      for (const gx of [0, 2, 4, 6]) {
        for (const gy of [2, 4, 6, 8]) {
          coords.push([gx, gy, 0]);
        }
      }
      coords.push([3, 0, 0], [3, 10, 0]);
      for (const gx of [1, 3, 5]) {
        coords.push([gx, 3, 1], [gx, 7, 1]);
      }
      coords.push([2, 5, 1], [4, 5, 1]);
      for (const gx of [2, 4]) {
        coords.push([gx, 4, 2], [gx, 6, 2]);
      }
      coords.push([2, 5, 3], [4, 5, 3]);
    }
    return buildSlots(coords);
  }

  if (s === 1) {
    // HSK 1: Sunlit Courtyard — 32 tiles (16 pairs), 2 open layers
    // L0: 8x3 = 24
    for (const gx of [0, 2, 4, 6, 8, 10, 12, 14]) {
      for (const gy of [0, 2, 4]) {
        coords.push([gx, gy, 0]);
      }
    }
    // L1: 4x2 = 8
    for (const gx of [4, 6, 8, 10]) {
      for (const gy of [1, 3]) {
        coords.push([gx, gy, 1]);
      }
    }
  } else if (s === 2) {
    // HSK 2: Porcelain Tea House — 32 tiles (16 pairs), 3 winged layers
    // L0: 6x3 + 2 side wings = 20
    for (const gx of [2, 4, 6, 8, 10, 12]) {
      for (const gy of [0, 2, 4]) {
        coords.push([gx, gy, 0]);
      }
    }
    coords.push([0, 2, 0], [14, 2, 0]);
    // L1: 4x2 = 8
    for (const gx of [4, 6, 8, 10]) {
      for (const gy of [1, 3]) {
        coords.push([gx, gy, 1]);
      }
    }
    // L2: 2x2 = 4
    for (const gx of [6, 8]) {
      for (const gy of [1, 3]) {
        coords.push([gx, gy, 2]);
      }
    }
  } else if (s === 3) {
    // HSK 3: Jade Courtyard — 32 tiles (16 pairs), 3-layer twin-gallery octagon
    // L0: octagonal base = 20 (outer rows 4x2 + inner rows 6x2)
    for (const gx of [2, 4, 6, 8]) {
      coords.push([gx, 0, 0], [gx, 6, 0]);
    }
    for (const gx of [0, 2, 4, 6, 8, 10]) {
      coords.push([gx, 2, 0], [gx, 4, 0]);
    }
    // L1: twin north/south galleries + side gatekeepers = 8
    for (const gx of [3, 5, 7]) {
      coords.push([gx, 1, 1], [gx, 5, 1]);
    }
    coords.push([2, 3, 1], [8, 3, 1]);
    // L2: twin gallery crowns = 4
    for (const gx of [4, 6]) {
      coords.push([gx, 1, 2], [gx, 5, 2]);
    }
  } else {
    // HSK 4: Grand Lantern Pagoda — 32 tiles (16 pairs), 4-layer stepped spire
    // L0: 6x3 = 18
    for (const gx of [0, 2, 4, 6, 8, 10]) {
      for (const gy of [0, 2, 4]) {
        coords.push([gx, gy, 0]);
      }
    }
    // L1: 4x2 = 8
    for (const gx of [2, 4, 6, 8]) {
      for (const gy of [1, 3]) {
        coords.push([gx, gy, 1]);
      }
    }
    // L2: 2x2 = 4
    for (const gx of [4, 6]) {
      for (const gy of [1, 3]) {
        coords.push([gx, gy, 2]);
      }
    }
    // L3: 2 crown lantern tiles locking the central spire
    coords.push([4, 2, 3], [6, 2, 3]);
  }

  return buildSlots(coords);
}

/**
 * Handcrafted symmetric presets for custom decks whose pair counts match classic
 * board sizes (12, 16, 20, or 24 pairs) in both landscape and portrait layouts.
 */
function getCustomPresetBlueprint(
  pairCount: number,
  orientation: BoardOrientation = 'landscape',
): BlueprintSlot[] | null {
  const coords: Array<[number, number, number]> = [];
  if (orientation === 'portrait') {
    if (pairCount === 12) {
      // 24 tiles: 4x4 base (16) + 2x4 L1 (8)
      for (const gx of [0, 2, 4, 6]) {
        for (const gy of [0, 2, 4, 6]) coords.push([gx, gy, 0]);
      }
      for (const gx of [2, 4]) {
        for (const gy of [0, 2, 4, 6]) coords.push([gx, gy, 1]);
      }
      return buildSlots(coords);
    }
    if (pairCount === 16) {
      return getStageBlueprint(2, 'portrait');
    }
    if (pairCount === 20) {
      // 40 tiles: 4x6 base (24) + 2x5 L1 (10) + 2x3 L2 (6)
      for (const gx of [0, 2, 4, 6]) {
        for (const gy of [0, 2, 4, 6, 8, 10]) coords.push([gx, gy, 0]);
      }
      for (const gx of [2, 4]) {
        for (const gy of [1, 3, 5, 7, 9]) coords.push([gx, gy, 1]);
      }
      for (const gx of [2, 4]) {
        for (const gy of [3, 5, 7]) coords.push([gx, gy, 2]);
      }
      return buildSlots(coords);
    }
    if (pairCount === 24) {
      // 48 tiles: 4x6 base (24) + 4x4 L1 (16) + 2x3 L2 (6) + 2 L3 crown
      for (const gx of [0, 2, 4, 6]) {
        for (const gy of [0, 2, 4, 6, 8, 10]) coords.push([gx, gy, 0]);
      }
      for (const gx of [0, 2, 4, 6]) {
        for (const gy of [2, 4, 6, 8]) coords.push([gx, gy, 1]);
      }
      for (const gx of [2, 4]) {
        for (const gy of [3, 5, 7]) coords.push([gx, gy, 2]);
      }
      coords.push([2, 5, 3], [4, 5, 3]);
      return buildSlots(coords);
    }
    return null;
  }

  if (pairCount === 12) {
    for (const gx of [0, 2, 4, 6, 8, 10]) {
      for (const gy of [0, 2, 4]) coords.push([gx, gy, 0]);
    }
    for (const gx of [3, 5, 7]) {
      for (const gy of [1, 3]) coords.push([gx, gy, 1]);
    }
    return buildSlots(coords);
  }
  if (pairCount === 16) {
    return getStageBlueprint(2, 'landscape');
  }
  if (pairCount === 20) {
    for (const gx of [2, 4, 6, 8, 10, 12]) {
      for (const gy of [0, 2, 4, 6]) coords.push([gx, gy, 0]);
    }
    for (const gx of [4, 6, 8, 10]) {
      for (const gy of [1, 3, 5]) coords.push([gx, gy, 1]);
    }
    for (const gx of [6, 8]) {
      for (const gy of [2, 4]) coords.push([gx, gy, 2]);
    }
    return buildSlots(coords);
  }
  if (pairCount === 24) {
    for (const gx of [2, 4, 6, 8, 10, 12]) {
      for (const gy of [0, 2, 4, 6]) coords.push([gx, gy, 0]);
    }
    coords.push([0, 2, 0], [0, 4, 0], [14, 2, 0], [14, 4, 0]);
    for (const gx of [4, 6, 8, 10]) {
      for (const gy of [1, 3, 5]) coords.push([gx, gy, 1]);
    }
    coords.push([2, 3, 1], [12, 3, 1]);
    for (const gx of [5, 7, 9]) {
      for (const gy of [2, 4]) coords.push([gx, gy, 2]);
    }
    return buildSlots(coords);
  }
  return null;
}

// ============================================================================
// FREE-TILE & PAIR MATCHING RULES
// ============================================================================

interface SpatialNode {
  gx: number;
  gy: number;
  z: number;
}

/**
 * Checks whether `node` is free (no tile overlapping above it AND at least one
 * of its left or right neighbors on the same layer is open).
 */
export function isSlotFree<T extends SpatialNode>(
  node: T,
  activeNodes: T[],
): boolean {
  let blockedLeft = false;
  let blockedRight = false;

  for (let i = 0; i < activeNodes.length; i++) {
    const other = activeNodes[i];
    if (other === node) continue;

    // Covered from above (any layer higher with XY overlap)
    if (
      other.z > node.z &&
      Math.abs(other.gx - node.gx) < 2 &&
      Math.abs(other.gy - node.gy) < 2
    ) {
      return false;
    }

    // Horizontal neighbor on same layer
    if (other.z === node.z && Math.abs(other.gy - node.gy) < 2) {
      const dx = other.gx - node.gx;
      if (dx < 0 && dx >= -2) {
        blockedLeft = true;
      } else if (dx > 0 && dx <= 2) {
        blockedRight = true;
      }
    }
  }

  return !blockedLeft || !blockedRight;
}

export function tilesFormValidPair(
  a: BoardTile,
  b: BoardTile,
  mode: LearningMode,
): boolean {
  if (a.id === b.id || a.removed || b.removed) return false;
  if (a.vocab.id !== b.vocab.id) return false;
  if (mode === 'beginner') return true;
  return a.face !== b.face;
}

export function getFreeTiles(tiles: BoardTile[]): BoardTile[] {
  const active = tiles.filter((t) => !t.removed);
  return active.filter((t) => isSlotFree(t, active));
}

export function getAvailablePairs(
  tiles: BoardTile[],
  mode: LearningMode,
): Array<[BoardTile, BoardTile]> {
  const free = getFreeTiles(tiles);
  const pairs: Array<[BoardTile, BoardTile]> = [];
  for (let i = 0; i < free.length; i++) {
    for (let j = i + 1; j < free.length; j++) {
      if (tilesFormValidPair(free[i], free[j], mode)) {
        pairs.push([free[i], free[j]]);
      }
    }
  }
  return pairs;
}

// ============================================================================
// GOLDEN PATH REVERSE-PEEL GENERATOR & DEDUCTION CHECK VERIFIER
// ============================================================================

function reversePeelSlots(
  slots: BlueprintSlot[],
): Array<[BlueprintSlot, BlueprintSlot]> | null {
  const remaining = [...slots];
  const pairs: Array<[BlueprintSlot, BlueprintSlot]> = [];

  while (remaining.length >= 2) {
    const free = remaining.filter((s) => isSlotFree(s, remaining));
    if (free.length < 2) {
      return null;
    }
    const shuffledFree = shuffle(free);
    const first = shuffledFree[0];
    // Prefer a second slot that is not immediately touching if possible for better visual spread
    let second = shuffledFree[1];
    for (let i = 1; i < shuffledFree.length; i++) {
      const cand = shuffledFree[i];
      const dist =
        Math.abs(cand.gx - first.gx) +
        Math.abs(cand.gy - first.gy) +
        Math.abs(cand.z - first.z) * 2;
      if (dist >= 4) {
        second = cand;
        break;
      }
    }
    pairs.push([first, second]);
    const idx1 = remaining.indexOf(first);
    if (idx1 >= 0) remaining.splice(idx1, 1);
    const idx2 = remaining.indexOf(second);
    if (idx2 >= 0) remaining.splice(idx2, 1);
  }

  return remaining.length === 0 ? pairs : null;
}

/**
 * Forward deterministic solver (Deduction Check) verifying that a generated
 * board has at least 2 valid free pairs on move 1 and can be cleared to 0 tiles.
 */
function verifyBoardSolvable(
  tiles: BoardTile[],
  mode: LearningMode,
  requireTwoInitialPairs: boolean,
): boolean {
  const sim = tiles.map((t) => ({...t}));
  const initialPairs = getAvailablePairs(sim, mode);
  if (requireTwoInitialPairs && initialPairs.length < 2 && sim.length >= 4) {
    return false;
  }

  // Greedy forward peel simulation
  let safety = sim.length + 4;
  while (safety-- > 0) {
    const activeCount = sim.reduce((acc, t) => acc + (t.removed ? 0 : 1), 0);
    if (activeCount === 0) return true;
    const pairs = getAvailablePairs(sim, mode);
    if (pairs.length === 0) return false;
    // Prefer clearing highest-layer pairs first in verification
    pairs.sort((p1, p2) => p2[0].z + p2[1].z - (p1[0].z + p1[1].z));
    pairs[0][0].removed = true;
    pairs[0][1].removed = true;
  }
  return false;
}

function getPairFaces(mode: LearningMode): [TileFaceKind, TileFaceKind] {
  if (mode === 'hanzi-english') return ['hanzi', 'english'];
  if (mode === 'hanzi-vietnamese') return ['hanzi', 'vietnamese'];
  if (mode === 'pinyin-vietnamese') return ['pinyin', 'vietnamese'];
  if (mode === 'hanzi-pinyin') return ['hanzi', 'pinyin'];
  return ['both', 'both'];
}

/**
 * Builds a symmetric, guaranteed-solvable layered blueprint for any pair count
 * (from 2 pairs / 4 tiles up to 30 pairs / 60 tiles), reusing the handcrafted
 * stage blueprints whenever the target pair count matches.
 */
export function buildAdaptiveLayeredBlueprint(
  pairCount: number,
  preferredStage?: number,
  orientation: BoardOrientation = 'landscape',
): BlueprintSlot[] {
  const clampedPairs = Math.max(2, Math.min(30, Math.floor(pairCount)));
  const totalTiles = clampedPairs * 2;

  if (preferredStage !== undefined) {
    const stageBp = getStageBlueprint(preferredStage, orientation);
    if (stageBp.length === totalTiles) return stageBp;
  }

  // Reuse iconic handcrafted blueprints for matching custom deck pair counts
  const customPreset = getCustomPresetBlueprint(clampedPairs, orientation);
  if (customPreset) return customPreset;

  const coords: Array<[number, number, number]> = [];

  if (orientation === 'portrait') {
    if (totalTiles <= 6) {
      const rows = totalTiles / 2;
      for (let r = 0; r < rows; r++) {
        coords.push([0, r * 2, 0], [2, r * 2, 0]);
      }
      return buildSlots(coords);
    }
    if (totalTiles === 8) {
      for (const gx of [0, 2]) {
        for (const gy of [0, 2, 4]) coords.push([gx, gy, 0]);
      }
      coords.push([0, 2, 1], [2, 2, 1]);
      return buildSlots(coords);
    }
    if (totalTiles === 10) {
      for (const gx of [0, 2]) {
        for (const gy of [0, 2, 4, 6]) coords.push([gx, gy, 0]);
      }
      coords.push([0, 3, 1], [2, 3, 1]);
      return buildSlots(coords);
    }

    // 4-column-wide tall portrait generator for 6..30 pairs (12..60 tiles)
    let baseRows = 3;
    if (totalTiles <= 18) {
      baseRows = 3; // 12 base + up to 6 upper
    } else if (totalTiles <= 26) {
      baseRows = 4; // 16 base + up to 10 upper
    } else if (totalTiles <= 38) {
      baseRows = 5; // 20 base + up to 18 upper
    } else if (totalTiles <= 48) {
      baseRows = 6; // 24 base + up to 24 upper
    } else {
      baseRows = 7; // 28 base + up to 32 upper (max 60 tiles)
    }

    for (let r = 0; r < baseRows; r++) {
      for (const gx of [0, 2, 4, 6]) {
        coords.push([gx, r * 2, 0]);
      }
    }

    let remaining = totalTiles - coords.length;
    const upperPairPool: Array<
      [[number, number, number], [number, number, number]]
    > = [];

    const pushPortraitLayer = (z: number, gxList: number[], gyList: number[]) => {
      for (const gy of gyList) {
        let left = 0;
        let right = gxList.length - 1;
        while (left < right) {
          upperPairPool.push([
            [gxList[left], gy, z],
            [gxList[right], gy, z],
          ]);
          left++;
          right--;
        }
      }
    };

    if (baseRows === 3) {
      pushPortraitLayer(1, [2, 4], [1, 3]);
      pushPortraitLayer(2, [2, 4], [2]);
    } else if (baseRows === 4) {
      pushPortraitLayer(1, [2, 4], [1, 3, 5]);
      pushPortraitLayer(2, [2, 4], [2, 4]);
    } else if (baseRows === 5) {
      pushPortraitLayer(1, [2, 4], [1, 3, 5, 7]);
      pushPortraitLayer(1, [0, 6], [2, 6]);
      pushPortraitLayer(2, [2, 4], [2, 4, 6]);
    } else if (baseRows === 6) {
      pushPortraitLayer(1, [2, 4], [1, 3, 5, 7, 9]);
      pushPortraitLayer(1, [0, 6], [2, 4, 6, 8]);
      pushPortraitLayer(2, [2, 4], [3, 5, 7]);
    } else {
      // baseRows === 7 (28 base + 20 L1 + 8 L2 + 4 L3 = 60 max)
      pushPortraitLayer(1, [0, 2, 4, 6], [1, 3, 5, 7, 9]);
      pushPortraitLayer(2, [2, 4], [2, 4, 6, 8]);
      pushPortraitLayer(3, [2, 4], [4, 6]);
    }

    for (const [pA, pB] of upperPairPool) {
      if (remaining < 2) break;
      coords.push(pA, pB);
      remaining -= 2;
    }

    return buildSlots(coords);
  }

  if (totalTiles <= 6) {
    // 2-3 pairs: crisp single-layer rectangle
    const cols = totalTiles / 2;
    for (let c = 0; c < cols; c++) {
      coords.push([c * 2, 0, 0], [c * 2, 2, 0]);
    }
    return buildSlots(coords);
  }

  if (totalTiles === 8) {
    // 4 pairs: 3x2 base + 2 centered crown tiles
    for (const gx of [0, 2, 4]) {
      for (const gy of [0, 2]) coords.push([gx, gy, 0]);
    }
    coords.push([1, 1, 1], [3, 1, 1]);
    return buildSlots(coords);
  }

  if (totalTiles === 10) {
    // 5 pairs: 4x2 base + 2 centered crown tiles
    for (const gx of [0, 2, 4, 6]) {
      for (const gy of [0, 2]) coords.push([gx, gy, 0]);
    }
    coords.push([2, 1, 1], [4, 1, 1]);
    return buildSlots(coords);
  }

  // General symmetric multi-layer generator for 6..29 pairs (12..58 tiles)
  let baseCols = 4;
  let baseRows = 3;
  let addWings = false;

  if (totalTiles <= 14) {
    baseCols = 4;
    baseRows = 2; // 8 base, up to 6 upper
  } else if (totalTiles <= 20) {
    baseCols = 4;
    baseRows = 3; // 12 base, up to 8 upper
  } else if (totalTiles <= 30) {
    baseCols = 6;
    baseRows = 3; // 18 base, up to 12 upper
  } else if (totalTiles <= 44) {
    baseCols = 6;
    baseRows = 4; // 24 base, up to 20 upper
  } else {
    baseCols = 6;
    baseRows = 4;
    addWings = true; // 26 base, up to 20+ upper
  }

  const baseStartGx = addWings ? 2 : 0;
  for (let c = 0; c < baseCols; c++) {
    for (let r = 0; r < baseRows; r++) {
      coords.push([baseStartGx + c * 2, r * 2, 0]);
    }
  }
  if (addWings) {
    const midY = (baseRows - 1);
    coords.push([0, midY, 0], [baseStartGx + baseCols * 2, midY, 0]);
  }

  let remaining = totalTiles - coords.length;

  // Build ordered symmetric pairs on L1, then L2, then L3
  const upperPairPool: Array<[[number, number, number], [number, number, number]]> = [];

  const pushLayerPairs = (
    z: number,
    gxList: number[],
    gyList: number[],
  ) => {
    for (const gy of gyList) {
      let left = 0;
      let right = gxList.length - 1;
      while (left < right) {
        upperPairPool.push([
          [gxList[left], gy, z],
          [gxList[right], gy, z],
        ]);
        left++;
        right--;
      }
    }
    // If gxList has a middle column and >= 2 rows, pair middle column symmetrically across rows
    if (gxList.length % 2 === 1 && gyList.length >= 2) {
      const midGx = gxList[Math.floor(gxList.length / 2)];
      let top = 0;
      let bot = gyList.length - 1;
      while (top < bot) {
        upperPairPool.push([
          [midGx, gyList[top], z],
          [midGx, gyList[bot], z],
        ]);
        top++;
        bot--;
      }
    }
  };

  if (baseCols === 4 && baseRows === 2) {
    pushLayerPairs(1, [2, 4], [0, 2]);
    pushLayerPairs(2, [2, 4], [1]);
  } else if (baseCols === 4 && baseRows === 3) {
    pushLayerPairs(1, [1, 3, 5], [1, 3]);
    pushLayerPairs(2, [2, 4], [2]);
  } else if (baseCols === 6 && baseRows === 3) {
    pushLayerPairs(1, [2, 4, 6, 8], [1, 3]);
    pushLayerPairs(2, [4, 6], [1, 3]);
  } else {
    const ox = baseStartGx;
    pushLayerPairs(1, [ox + 2, ox + 4, ox + 6, ox + 8], [1, 3, 5]);
    pushLayerPairs(2, [ox + 4, ox + 6], [1, 3, 5]);
    pushLayerPairs(3, [ox + 4, ox + 6], [3]);
  }

  for (const [pA, pB] of upperPairPool) {
    if (remaining < 2) break;
    coords.push(pA, pB);
    remaining -= 2;
  }

  return buildSlots(coords);
}

/**
 * Generates a guaranteed-solvable board for the given stage, deck words, and learning mode.
 * Supports randomized sampling from large pools (e.g. 60-word HSK decks) prioritizing
 * unmastered words, and automatically adapts board size for custom decks of any size.
 */
export function generateSolvableBoard(
  stage: number,
  deckWords: VocabItem[],
  mode: LearningMode,
  options?: {
    masteredIds?: string[];
    isCustomDeck?: boolean;
    maxCustomPairs?: number;
    orientation?: BoardOrientation;
  },
): BoardTile[] {
  if (deckWords.length < 2) return [];

  const isCustom = Boolean(options?.isCustomDeck);
  const orientation: BoardOrientation = options?.orientation ?? 'landscape';
  const stageBp = getStageBlueprint(stage, orientation);
  const defaultPairCount = isCustom
    ? Math.min(deckWords.length, options?.maxCustomPairs ?? 24)
    : Math.min(deckWords.length, Math.floor(stageBp.length / 2));

  const blueprint = buildAdaptiveLayeredBlueprint(
    defaultPairCount,
    isCustom ? undefined : stage,
    orientation,
  );
  const pairCount = Math.min(
    deckWords.length,
    Math.floor(blueprint.length / 2),
  );
  const chosenWords = selectBoardWords(
    deckWords,
    pairCount,
    options?.masteredIds,
  );
  const [faceA, faceB] = getPairFaces(mode);

  let bestTiles: BoardTile[] | null = null;

  for (let attempt = 0; attempt < 24; attempt++) {
    const slotPairs = reversePeelSlots(blueprint);
    if (!slotPairs || slotPairs.length !== pairCount) continue;

    const tiles: BoardTile[] = [];
    for (let i = 0; i < slotPairs.length; i++) {
      const [slotA, slotB] = slotPairs[i];
      const vocab = chosenWords[i % chosenWords.length];
      const swapFaces = Math.random() < 0.5;
      const fA = swapFaces ? faceB : faceA;
      const fB = swapFaces ? faceA : faceB;

      tiles.push(
        {
          id: `t_${stage}_${slotA.slotIndex}_${i}_a`,
          slotIndex: slotA.slotIndex,
          gx: slotA.gx,
          gy: slotA.gy,
          z: slotA.z,
          vocab,
          face: fA,
          removed: false,
          lift: 0,
          shakeTimer: 0,
          hintPulse: 0,
          spawnDelay: (slotA.z * 0.08 + slotA.gx * 0.012) * 0.6,
          spawnProgress: 0,
        },
        {
          id: `t_${stage}_${slotB.slotIndex}_${i}_b`,
          slotIndex: slotB.slotIndex,
          gx: slotB.gx,
          gy: slotB.gy,
          z: slotB.z,
          vocab,
          face: fB,
          removed: false,
          lift: 0,
          shakeTimer: 0,
          hintPulse: 0,
          spawnDelay: (slotB.z * 0.08 + slotB.gx * 0.012) * 0.6,
          spawnProgress: 0,
        },
      );
    }

    // Deduction check: verify move-1 openings & full forward clear
    if (verifyBoardSolvable(tiles, mode, true)) {
      return sortTilesForRender(tiles);
    }
    if (!bestTiles && verifyBoardSolvable(tiles, mode, false)) {
      bestTiles = tiles;
    }
  }

  // Fallback: guaranteed solvable even if initial pairs == 1
  if (bestTiles) return sortTilesForRender(bestTiles);

  // Deterministic last-resort reverse peel (with flat grid fallback if ever needed)
  let fallbackPairs = reversePeelSlots(blueprint);
  if (!fallbackPairs || fallbackPairs.length !== pairCount) {
    const cols =
      orientation === 'portrait'
        ? Math.min(4, Math.max(2, Math.ceil(Math.sqrt(pairCount))))
        : Math.min(8, Math.max(2, Math.ceil(Math.sqrt(pairCount * 2))));
    const flatSlots: BlueprintSlot[] = Array.from(
      {length: pairCount * 2},
      (_, idx) => ({
        slotIndex: idx,
        gx: (idx % cols) * 2,
        gy: Math.floor(idx / cols) * 2,
        z: 0,
      }),
    );
    fallbackPairs = reversePeelSlots(flatSlots) ?? [];
  }
  const fallbackTiles: BoardTile[] = [];
  fallbackPairs.forEach(([slotA, slotB], i) => {
    const vocab = chosenWords[i % chosenWords.length];
    fallbackTiles.push(
      {
        id: `tf_${stage}_${slotA.slotIndex}_a`,
        slotIndex: slotA.slotIndex,
        gx: slotA.gx,
        gy: slotA.gy,
        z: slotA.z,
        vocab,
        face: faceA,
        removed: false,
        lift: 0,
        shakeTimer: 0,
        hintPulse: 0,
        spawnDelay: 0,
        spawnProgress: 1,
      },
      {
        id: `tf_${stage}_${slotB.slotIndex}_b`,
        slotIndex: slotB.slotIndex,
        gx: slotB.gx,
        gy: slotB.gy,
        z: slotB.z,
        vocab,
        face: faceB,
        removed: false,
        lift: 0,
        shakeTimer: 0,
        hintPulse: 0,
        spawnDelay: 0,
        spawnProgress: 1,
      },
    );
  });
  return sortTilesForRender(fallbackTiles);
}

/**
 * Reshuffles the remaining active tiles into a guaranteed-solvable arrangement
 * over the exact remaining tile slots using reverse-peel pairing.
 */
export function reshuffleRemainingTiles(
  tiles: BoardTile[],
  mode: LearningMode,
  orientation: BoardOrientation = 'landscape',
): BoardTile[] {
  const active = tiles.filter((t) => !t.removed);
  if (active.length < 2) return tiles;

  // Group remaining active tiles into their valid vocab pairs
  const vocabPairs: Array<[BoardTile, BoardTile]> = [];
  const used = new Set<string>();
  for (let i = 0; i < active.length; i++) {
    if (used.has(active[i].id)) continue;
    for (let j = i + 1; j < active.length; j++) {
      if (used.has(active[j].id)) continue;
      if (tilesFormValidPair(active[i], active[j], mode)) {
        vocabPairs.push([active[i], active[j]]);
        used.add(active[i].id);
        used.add(active[j].id);
        break;
      }
    }
  }

  const remainingSlots: BlueprintSlot[] = active.map((t) => ({
    slotIndex: t.slotIndex,
    gx: t.gx,
    gy: t.gy,
    z: t.z,
  }));

  for (let attempt = 0; attempt < 24; attempt++) {
    const slotPairs = reversePeelSlots(remainingSlots);
    if (!slotPairs || slotPairs.length !== vocabPairs.length) continue;

    const shuffledVocabPairs = shuffle(vocabPairs);
    const updatedActive: BoardTile[] = [];

    for (let i = 0; i < slotPairs.length; i++) {
      const [sA, sB] = slotPairs[i];
      const [tA, tB] = shuffledVocabPairs[i];
      const swap = Math.random() < 0.5;
      const firstTile = swap ? tB : tA;
      const secondTile = swap ? tA : tB;
      updatedActive.push(
        {
          ...firstTile,
          slotIndex: sA.slotIndex,
          gx: sA.gx,
          gy: sA.gy,
          z: sA.z,
          lift: 0,
          shakeTimer: 0,
          hintPulse: 0,
          spawnDelay: i * 0.01,
          spawnProgress: 0.25,
        },
        {
          ...secondTile,
          slotIndex: sB.slotIndex,
          gx: sB.gx,
          gy: sB.gy,
          z: sB.z,
          lift: 0,
          shakeTimer: 0,
          hintPulse: 0,
          spawnDelay: i * 0.01,
          spawnProgress: 0.25,
        },
      );
    }

    if (verifyBoardSolvable(updatedActive, mode, active.length >= 6)) {
      const removed = tiles.filter((t) => t.removed);
      return sortTilesForRender([...removed, ...updatedActive]);
    }
  }

  // Fallback: if remaining geometry was unusual, place remaining pairs on a clean 2D grid
  const cols =
    orientation === 'portrait'
      ? Math.min(4, Math.max(2, Math.ceil(Math.sqrt(active.length * 0.65))))
      : Math.min(8, Math.max(2, Math.ceil(Math.sqrt(active.length * 1.5))));
  const flatSlots: BlueprintSlot[] = active.map((_, idx) => ({
    slotIndex: idx,
    gx: (idx % cols) * 2,
    gy: Math.floor(idx / cols) * 2,
    z: 0,
  }));
  const flatPairs = reversePeelSlots(flatSlots) ?? [];
  const shuffledVocabPairs = shuffle(vocabPairs);
  const rebuilt: BoardTile[] = [];
  flatPairs.forEach(([sA, sB], i) => {
    const [tA, tB] = shuffledVocabPairs[i];
    rebuilt.push(
      {
        ...tA,
        slotIndex: sA.slotIndex,
        gx: sA.gx,
        gy: sA.gy,
        z: 0,
        lift: 0,
        shakeTimer: 0,
        hintPulse: 0,
        spawnDelay: 0,
        spawnProgress: 0.4,
      },
      {
        ...tB,
        slotIndex: sB.slotIndex,
        gx: sB.gx,
        gy: sB.gy,
        z: 0,
        lift: 0,
        shakeTimer: 0,
        hintPulse: 0,
        spawnDelay: 0,
        spawnProgress: 0.4,
      },
    );
  });
  const removed = tiles.filter((t) => t.removed);
  return sortTilesForRender([...removed, ...rebuilt]);
}

/**
 * Re-arranges remaining active tiles into a guaranteed-solvable layered
 * formation suited to a newly rotated viewport orientation (`portrait` or
 * `landscape`), preserving the exact remaining vocabulary pairs and progress.
 */
export function relayoutTilesForOrientation(
  tiles: BoardTile[],
  mode: LearningMode,
  stage: number,
  isCustomDeck: boolean,
  orientation: BoardOrientation,
): BoardTile[] {
  const active = tiles.filter((t) => !t.removed);
  if (active.length < 2) return tiles;

  const vocabPairs: Array<[BoardTile, BoardTile]> = [];
  const used = new Set<string>();
  for (let i = 0; i < active.length; i++) {
    if (used.has(active[i].id)) continue;
    for (let j = i + 1; j < active.length; j++) {
      if (used.has(active[j].id)) continue;
      if (tilesFormValidPair(active[i], active[j], mode)) {
        vocabPairs.push([active[i], active[j]]);
        used.add(active[i].id);
        used.add(active[j].id);
        break;
      }
    }
  }

  if (vocabPairs.length === 0) return tiles;

  const removed = tiles.filter((t) => t.removed);

  // Single remaining pair: simple side-by-side layout
  if (vocabPairs.length === 1) {
    const [tA, tB] = vocabPairs[0];
    return sortTilesForRender([
      ...removed,
      {...tA, slotIndex: 0, gx: 0, gy: 0, z: 0, lift: 0, shakeTimer: 0, spawnDelay: 0, spawnProgress: 1},
      {...tB, slotIndex: 1, gx: 2, gy: 0, z: 0, lift: 0, shakeTimer: 0, spawnDelay: 0, spawnProgress: 1},
    ]);
  }

  const targetBlueprint = buildAdaptiveLayeredBlueprint(
    vocabPairs.length,
    isCustomDeck ? undefined : stage,
    orientation,
  );

  for (let attempt = 0; attempt < 24; attempt++) {
    const slotPairs = reversePeelSlots(targetBlueprint);
    if (!slotPairs || slotPairs.length !== vocabPairs.length) continue;

    const updatedActive: BoardTile[] = [];
    for (let i = 0; i < slotPairs.length; i++) {
      const [sA, sB] = slotPairs[i];
      const [tA, tB] = vocabPairs[i];
      updatedActive.push(
        {
          ...tA,
          slotIndex: sA.slotIndex,
          gx: sA.gx,
          gy: sA.gy,
          z: sA.z,
          lift: 0,
          shakeTimer: 0,
          spawnDelay: 0,
          spawnProgress: 1,
        },
        {
          ...tB,
          slotIndex: sB.slotIndex,
          gx: sB.gx,
          gy: sB.gy,
          z: sB.z,
          lift: 0,
          shakeTimer: 0,
          spawnDelay: 0,
          spawnProgress: 1,
        },
      );
    }

    if (verifyBoardSolvable(updatedActive, mode, vocabPairs.length >= 3)) {
      return sortTilesForRender([...removed, ...updatedActive]);
    }
  }

  return reshuffleRemainingTiles(tiles, mode, orientation);
}

/**
 * Painter's algorithm sort: lower layers first, then top-left to bottom-right
 * so the bottom-right 2.5D porcelain bevel never clips an adjacent tile.
 */
export function sortTilesForRender(tiles: BoardTile[]): BoardTile[] {
  return [...tiles].sort((a, b) => {
    if (a.z !== b.z) return a.z - b.z;
    if (a.gy !== b.gy) return a.gy - b.gy;
    return a.gx - b.gx;
  });
}

// ============================================================================
// RESPONSIVE VIEWPORT-FIT CAMERA & HIT TESTING
// ============================================================================

export function computeBoardMetrics(
  tiles: BoardTile[],
  canvasWidth: number,
  canvasHeight: number,
  tileAspectRatio: number,
  layerOffsetXRatio: number,
  layerOffsetYRatio: number,
  padX: number,
  padTop: number,
  padBottom: number,
  maxTileH = 172,
): BoardLayoutMetrics {
  if (!tiles.length) {
    return {
      tileW: 100,
      tileH: 120,
      offsetX: 9,
      offsetY: 10,
      originX: canvasWidth / 2,
      originY: canvasHeight / 2,
      minGx: 0,
      minGy: 0,
    };
  }

  let minGx = Infinity;
  let maxGx = -Infinity;
  let minGy = Infinity;
  let maxGy = -Infinity;
  let maxZ = 0;

  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (t.gx < minGx) minGx = t.gx;
    if (t.gx > maxGx) maxGx = t.gx;
    if (t.gy < minGy) minGy = t.gy;
    if (t.gy > maxGy) maxGy = t.gy;
    if (t.z > maxZ) maxZ = t.z;
  }

  const spanX = (maxGx - minGx) / 2 + 1; // in tile widths
  const spanY = (maxGy - minGy) / 2 + 1; // in tile heights

  const availW = Math.max(200, canvasWidth - padX * 2);
  const availH = Math.max(180, canvasHeight - padTop - padBottom);

  // Account for 2.5D bevel protrusion and layer stack lift
  const extraWRatio = (maxZ + 1) * layerOffsetXRatio;
  const extraHRatio = (maxZ + 1) * layerOffsetYRatio;

  const maxWByWidth = availW / (spanX + extraWRatio);
  const maxHByHeight = availH / (spanY + extraHRatio);
  const tileH = Math.min(maxHByHeight, maxWByWidth / tileAspectRatio, maxTileH);
  const tileW = tileH * tileAspectRatio;

  const offsetX = tileW * layerOffsetXRatio;
  const offsetY = tileH * layerOffsetYRatio;

  const totalBoardW = spanX * tileW + extraWRatio * tileW;
  const totalBoardH = spanY * tileH + extraHRatio * tileH;

  const originX = (canvasWidth - totalBoardW) / 2 + maxZ * offsetX * 0.45;
  const originY =
    padTop + (availH - totalBoardH) / 2 + maxZ * offsetY * 0.55;

  return {
    tileW,
    tileH,
    offsetX,
    offsetY,
    originX,
    originY,
    minGx,
    minGy,
  };
}

export function getTileScreenRect(
  tile: BoardTile,
  m: BoardLayoutMetrics,
): TileScreenRect {
  // Higher layers shift slightly up-left so their bottom-right porcelain thickness reveals depth cleanly
  const x =
    m.originX + ((tile.gx - m.minGx) / 2) * m.tileW - tile.z * m.offsetX;
  const y =
    m.originY +
    ((tile.gy - m.minGy) / 2) * m.tileH -
    tile.z * m.offsetY -
    tile.lift;
  return {
    x,
    y,
    w: m.tileW,
    h: m.tileH,
    cx: x + m.tileW / 2,
    cy: y + m.tileH / 2,
  };
}

/**
 * Hit-tests tiles from top layer downward. Optionally applies ergonomic touch
 * forgiveness toward free tiles if the exact pointer hits just outside an edge.
 */
export function hitTestTile(
  px: number,
  py: number,
  tiles: BoardTile[],
  metrics: BoardLayoutMetrics,
  freeIdSet: Set<string>,
  touchForgivenessPx: number,
): BoardTile | null {
  // Exact hit test top-to-bottom (reverse of render order)
  for (let i = tiles.length - 1; i >= 0; i--) {
    const t = tiles[i];
    if (t.removed) continue;
    const r = getTileScreenRect(t, metrics);
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      return t;
    }
  }

  // Touch forgiveness: snap to closest FREE tile within forgiveness radius
  if (touchForgivenessPx > 0) {
    let best: BoardTile | null = null;
    let bestDist = touchForgivenessPx;
    for (let i = tiles.length - 1; i >= 0; i--) {
      const t = tiles[i];
      if (t.removed || !freeIdSet.has(t.id)) continue;
      const r = getTileScreenRect(t, metrics);
      const dx = Math.max(r.x - px, 0, px - (r.x + r.w));
      const dy = Math.max(r.y - py, 0, py - (r.y + r.h));
      const dist = Math.hypot(dx, dy);
      if (dist <= bestDist) {
        bestDist = dist;
        best = t;
      }
    }
    return best;
  }

  return null;
}

/**
 * Spatial keyboard / D-Pad navigator across free tiles.
 */
export function findNextFreeTileInDirection(
  currentId: string | null,
  dir: 'left' | 'right' | 'up' | 'down',
  freeTiles: BoardTile[],
  metrics: BoardLayoutMetrics,
): BoardTile | null {
  if (!freeTiles.length) return null;
  const current = currentId
    ? freeTiles.find((t) => t.id === currentId) ?? null
    : null;
  if (!current) {
    // Pick top-leftmost free tile
    return [...freeTiles].sort((a, b) => a.gy - b.gy || a.gx - b.gx)[0];
  }

  const curRect = getTileScreenRect(current, metrics);
  const dirVec =
    dir === 'left'
      ? {x: -1, y: 0}
      : dir === 'right'
        ? {x: 1, y: 0}
        : dir === 'up'
          ? {x: 0, y: -1}
          : {x: 0, y: 1};

  let best: BoardTile | null = null;
  let bestScore = Infinity;

  for (let i = 0; i < freeTiles.length; i++) {
    const cand = freeTiles[i];
    if (cand.id === current.id) continue;
    const r = getTileScreenRect(cand, metrics);
    const dx = r.cx - curRect.cx;
    const dy = r.cy - curRect.cy;
    const along = dx * dirVec.x + dy * dirVec.y;
    if (along <= 6) continue;
    const perp = Math.abs(dx * dirVec.y - dy * dirVec.x);
    const score = along + perp * 2.1;
    if (score < bestScore) {
      bestScore = score;
      best = cand;
    }
  }

  return best ?? current;
}
