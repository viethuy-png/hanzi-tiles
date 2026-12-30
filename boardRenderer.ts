import {THEME} from './constants';
import {LearningMode} from './hanziData';
import {
  BoardLayoutMetrics,
  BoardTile,
  getTileScreenRect,
  TileFaceKind,
} from './boardEngine';

export interface PetalParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'petal' | 'spark' | 'confetti';
}

export interface MatchArcEffect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ClearingTileEffect {
  x: number;
  y: number;
  w: number;
  h: number;
  face: TileFaceKind;
  label: string;
  toneColor: string;
  life: number;
  maxLife: number;
}

export interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  subText?: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface BoardRenderContext {
  tiles: BoardTile[];
  metrics: BoardLayoutMetrics;
  freeIdSet: Set<string>;
  selectedId: string | null;
  hoveredId: string | null;
  focusedId: string | null;
  hintPairIds: [string, string] | null;
  showPinyin: boolean;
  learningMode: LearningMode;
  assistToneHint: number | null;
  timeSec: number;
  particles: PetalParticle[];
  arcs: MatchArcEffect[];
  clearingTiles: ClearingTileEffect[];
  popups: FloatingPopup[];
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Draws the airy sunlit warm-ivory and sage-mist backdrop with subtle
 * procedural lattice watermarks and botanical plum-blossom accents.
 */
export function drawSunlitBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
): void {
  const bgGrad = ctx.createLinearGradient(0, 0, width * 0.45, height);
  bgGrad.addColorStop(0, THEME.bgWarmTop);
  bgGrad.addColorStop(0.55, '#F3F5EC');
  bgGrad.addColorStop(1, THEME.bgSageBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Soft sunlit radial halo behind center playfield
  const halo = ctx.createRadialGradient(
    width * 0.5,
    height * 0.46,
    40,
    width * 0.5,
    height * 0.46,
    Math.max(width, height) * 0.62,
  );
  halo.addColorStop(0, 'rgba(255, 253, 245, 0.85)');
  halo.addColorStop(0.65, 'rgba(255, 252, 240, 0.15)');
  halo.addColorStop(1, 'rgba(210, 229, 218, 0.18)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric lattice grid watermark
  ctx.save();
  ctx.strokeStyle = THEME.bgLatticeStroke;
  ctx.lineWidth = 1.25;
  const step = 64;
  for (let x = 32; x < width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 32; y < height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Delicate Chinese corner fretwork motifs (scaled proportionally for portrait & landscape)
  const minDim = Math.min(width, height);
  const margin = Math.max(14, Math.round(minDim * 0.025));
  const fret = Math.max(34, Math.min(56, Math.round(minDim * 0.062)));
  ctx.strokeStyle = 'rgba(43, 94, 83, 0.14)';
  ctx.lineWidth = 2;
  const drawCorner = (cx: number, cy: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.beginPath();
    ctx.moveTo(0, fret);
    ctx.lineTo(0, 0);
    ctx.lineTo(fret, 0);
    ctx.moveTo(9, fret * 0.72);
    ctx.lineTo(9, 9);
    ctx.lineTo(fret * 0.72, 9);
    ctx.stroke();
    ctx.restore();
  };
  drawCorner(margin, margin, 1, 1);
  drawCorner(width - margin, margin, -1, 1);
  drawCorner(margin, height - margin, 1, -1);
  drawCorner(width - margin, height - margin, -1, -1);

  // Soft decorative plum-blossom rings in diagonal corners (gentle breathing)
  const drift = Math.sin(timeSec * 0.6) * 4;
  const bScale = Math.max(0.68, Math.min(1, minDim / 900));
  const drawBlossom = (bx: number, by: number, rad: number, color: string) => {
    ctx.save();
    ctx.translate(bx, by);
    ctx.fillStyle = color;
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 + timeSec * 0.04;
      ctx.beginPath();
      ctx.arc(
        Math.cos(a) * rad * 0.68,
        Math.sin(a) * rad * 0.68,
        Math.max(0, rad * 0.56),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.fillStyle = THEME.bgGoldAccent;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0, rad * 0.35), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  drawBlossom(84 * bScale + 26 + drift, 96 * bScale + 28, 24 * bScale, THEME.bgBlossomAccent);
  drawBlossom(138 * bScale + 28, 66 * bScale + 22 - drift * 0.5, 15 * bScale, THEME.bgBlossomAccent);
  drawBlossom(width - (90 * bScale + 28) - drift, height - (88 * bScale + 24), 26 * bScale, THEME.bgBlossomAccent);
  drawBlossom(width - (146 * bScale + 30), height - (62 * bScale + 20) + drift * 0.5, 16 * bScale, THEME.bgBlossomAccent);
  ctx.restore();
}

interface CenteredTextOptions {
  fontFamily: string;
  fontWeight?: number;
  baseFontSize: number;
  minFontSize?: number;
  maxWidth: number;
  maxHeight: number;
  lineHeightRatio?: number;
  glyphHeightRatio?: number;
  allowWrap?: boolean;
}

/**
 * Renders a single-line or balanced multi-line label strictly centered both
 * horizontally and vertically at `(centerX, centerY)`, auto-fitting cleanly to
 * `(maxWidth, maxHeight)` without clipping CJK glyphs, Pinyin tone marks, or
 * stacked Vietnamese diacritics (e.g., ế, ộ, ử, ặ, ữ).
 */
function drawCenteredTileText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  options: CenteredTextOptions,
): void {
  const {
    fontFamily,
    fontWeight = 700,
    baseFontSize,
    minFontSize = 11,
    maxWidth,
    maxHeight,
    lineHeightRatio = 1.28,
    glyphHeightRatio = 1.32,
    allowWrap = true,
  } = options;

  let fontSize = Math.max(minFontSize, Math.round(baseFontSize));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;

  // Choose single line or most balanced 2-line (or 3-line for long phrases) wrap
  let lines: string[] = [text];
  if (allowWrap && text.includes(' ') && ctx.measureText(text).width > maxWidth) {
    const words = text.split(' ').filter(Boolean);
    if (words.length >= 2) {
      let bestLines: string[] = [words[0], words.slice(1).join(' ')];
      let bestMaxW = Infinity;

      for (let split = 1; split < words.length; split++) {
        const l1 = words.slice(0, split).join(' ');
        const l2 = words.slice(split).join(' ');
        const mw = Math.max(
          ctx.measureText(l1).width,
          ctx.measureText(l2).width,
        );
        if (mw < bestMaxW) {
          bestMaxW = mw;
          bestLines = [l1, l2];
        }
      }

      // If 3+ words still exceed maxWidth significantly on 2 lines, try balanced 3-line wrap
      if (words.length >= 3 && bestMaxW > maxWidth * 1.25) {
        let best3Lines: string[] | null = null;
        let best3MaxW = bestMaxW;
        for (let s1 = 1; s1 < words.length - 1; s1++) {
          for (let s2 = s1 + 1; s2 < words.length; s2++) {
            const l1 = words.slice(0, s1).join(' ');
            const l2 = words.slice(s1, s2).join(' ');
            const l3 = words.slice(s2).join(' ');
            const mw = Math.max(
              ctx.measureText(l1).width,
              ctx.measureText(l2).width,
              ctx.measureText(l3).width,
            );
            if (mw < best3MaxW) {
              best3MaxW = mw;
              best3Lines = [l1, l2, l3];
            }
          }
        }
        if (best3Lines) {
          bestLines = best3Lines;
        }
      }

      lines = bestLines;
    }
  }

  // Fit width without horizontal distortion
  const measureWidestLine = (size: number): number => {
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    let widest = 0;
    for (let i = 0; i < lines.length; i++) {
      const w = ctx.measureText(lines[i]).width;
      if (w > widest) widest = w;
    }
    return widest;
  };

  let widest = measureWidestLine(fontSize);
  if (widest > maxWidth && widest > 0) {
    fontSize = Math.max(minFontSize, Math.floor(fontSize * (maxWidth / widest)));
    widest = measureWidestLine(fontSize);
    while (fontSize > minFontSize && widest > maxWidth) {
      fontSize -= 1;
      widest = measureWidestLine(fontSize);
    }
  }

  // Fit total block height (reserving room for stacked diacritics & descenders)
  const heightDivisor =
    lines.length === 1
      ? glyphHeightRatio
      : (lines.length - 1) * lineHeightRatio + glyphHeightRatio;
  const maxFontByHeight = Math.floor(maxHeight / heightDivisor);
  if (fontSize > maxFontByHeight) {
    fontSize = Math.max(minFontSize, maxFontByHeight);
  }

  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;

  // Compute exact vertical baselines centered on centerY with gentle optical ink centering
  const lineStep = fontSize * lineHeightRatio;
  const firstY = centerY - ((lines.length - 1) * lineStep) / 2;

  let opticalOffsetY = 0;
  const mFirst = ctx.measureText(lines[0]);
  const mLast = ctx.measureText(lines[lines.length - 1]);
  const topAscent = mFirst.actualBoundingBoxAscent;
  const bottomDescent = mLast.actualBoundingBoxDescent;
  if (
    Number.isFinite(topAscent) &&
    Number.isFinite(bottomDescent) &&
    topAscent + bottomDescent > 0
  ) {
    const rawShift = (topAscent - bottomDescent) / 2;
    const maxShift = fontSize * 0.16;
    opticalOffsetY = Math.max(-maxShift, Math.min(maxShift, rawShift));
  }

  for (let i = 0; i < lines.length; i++) {
    const lineY = firstY + i * lineStep + opticalOffsetY;
    const lineWidth = ctx.measureText(lines[i]).width;
    if (lineWidth > maxWidth) {
      ctx.fillText(lines[i], centerX, lineY, maxWidth);
    } else {
      ctx.fillText(lines[i], centerX, lineY);
    }
  }
}

/**
 * Draws the single centered label for a tile face (Hanzi, Pinyin, English, or Vietnamese).
 * Guarantees strictly ONE type of text per tile with zero secondary subtitles.
 */
function renderSingleTileLabel(
  ctx: CanvasRenderingContext2D,
  face: TileFaceKind,
  label: string,
  centerX: number,
  centerY: number,
  tileW: number,
  tileH: number,
  color: string,
): void {
  const innerPadX =
    face === 'pinyin'
      ? Math.max(7, tileW * 0.072)
      : Math.max(8, tileW * 0.082);
  const maxTextW = Math.max(24, tileW - innerPadX * 2);
  const maxTextH = Math.max(24, tileH * 0.68);

  ctx.fillStyle = color;

  if (face === 'hanzi' || face === 'both') {
    const charLen = Math.max(1, Array.from(label).length);
    const baseHanziSize =
      charLen === 1
        ? Math.min(tileH * 0.48, tileW * 0.6)
        : charLen === 2
          ? Math.min(tileH * 0.37, tileW * 0.45)
          : charLen === 3
            ? Math.min(tileH * 0.29, tileW * 0.31)
            : charLen === 4
              ? Math.min(tileH * 0.25, tileW * 0.235)
              : Math.min(tileH * 0.21, tileW * 0.19);
    drawCenteredTileText(ctx, label, centerX, centerY, {
      fontFamily: THEME.fontFamily,
      fontWeight: 700,
      baseFontSize: baseHanziSize,
      minFontSize: 9,
      maxWidth: maxTextW,
      maxHeight: maxTextH,
      glyphHeightRatio: 1.08,
      allowWrap: false,
    });
  } else if (face === 'pinyin') {
    const pyLen = Math.max(1, label.length);
    const basePySize =
      pyLen >= 13
        ? Math.max(12, tileW * 0.16)
        : pyLen >= 9
          ? Math.max(13, tileW * 0.195)
          : pyLen >= 7
            ? Math.max(15, tileW * 0.23)
            : Math.max(18, tileW * 0.275);
    drawCenteredTileText(ctx, label, centerX, centerY, {
      fontFamily: THEME.fontFamily,
      fontWeight: 800,
      baseFontSize: basePySize,
      minFontSize: 9,
      maxWidth: maxTextW,
      maxHeight: maxTextH,
      lineHeightRatio: 1.24,
      glyphHeightRatio: 1.32,
      allowWrap: true,
    });
  } else if (face === 'vietnamese') {
    const baseViSize = Math.max(14, tileW * 0.225);
    drawCenteredTileText(ctx, label, centerX, centerY, {
      fontFamily: THEME.vietnameseFontFamily,
      fontWeight: 700,
      baseFontSize: baseViSize,
      minFontSize: 9,
      maxWidth: maxTextW,
      maxHeight: maxTextH,
      lineHeightRatio: 1.32,
      glyphHeightRatio: 1.34,
      allowWrap: true,
    });
  } else {
    // English meaning face
    const baseEnSize = Math.max(14, tileW * 0.23);
    drawCenteredTileText(ctx, label, centerX, centerY, {
      fontFamily: THEME.fontFamily,
      fontWeight: 700,
      baseFontSize: baseEnSize,
      minFontSize: 9,
      maxWidth: maxTextW,
      maxHeight: maxTextH,
      lineHeightRatio: 1.24,
      glyphHeightRatio: 1.28,
      allowWrap: true,
    });
  }
}

/**
 * Draws a single 2.5D porcelain Mandarin tile.
 */
function drawPorcelainTile(
  ctx: CanvasRenderingContext2D,
  tile: BoardTile,
  rc: BoardRenderContext,
): void {
  const {metrics, freeIdSet, selectedId, hoveredId, focusedId, hintPairIds} =
    rc;
  const isFree = freeIdSet.has(tile.id);
  const isSelected = selectedId === tile.id;
  const isHovered = hoveredId === tile.id && isFree;
  const isFocused = focusedId === tile.id && isFree;
  const isHinted =
    hintPairIds !== null &&
    (hintPairIds[0] === tile.id || hintPairIds[1] === tile.id);

  const rect = getTileScreenRect(tile, metrics);
  const wobbleX =
    tile.shakeTimer > 0
      ? Math.sin(tile.shakeTimer * 48) * 7 * Math.min(1, tile.shakeTimer / 0.32)
      : 0;

  // Ease-out spawn scale
  const sp = Math.max(0, Math.min(1, tile.spawnProgress));
  const easeSp = 1 - Math.pow(1 - sp, 3);
  if (easeSp <= 0.01) return;

  const x = rect.x + wobbleX;
  const y = rect.y + (1 - easeSp) * 16;
  const w = rect.w;
  const h = rect.h;
  const radius = Math.max(8, w * 0.12);
  const bevelX = Math.max(6, metrics.offsetX * 0.92);
  const bevelY = Math.max(7, metrics.offsetY * 0.95);

  ctx.save();
  ctx.globalAlpha = easeSp;
  if (easeSp < 0.999) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.translate(cx, cy);
    const sc = 0.84 + 0.16 * easeSp;
    ctx.scale(sc, sc);
    ctx.translate(-cx, -cy);
  }

  // 1. Soft Ambient Ground / Layer Drop Shadow
  const shadowDrop = 4 + tile.lift * 0.75 + tile.z * 1.4;
  ctx.save();
  ctx.shadowColor = isSelected ? THEME.tileShadowSelected : THEME.tileShadow;
  ctx.shadowBlur = isSelected ? 22 : 12 + tile.lift * 0.8;
  ctx.shadowOffsetX = bevelX * 0.65;
  ctx.shadowOffsetY = bevelY * 0.75 + shadowDrop * 0.5;
  drawRoundedRectPath(ctx, x + bevelX * 0.35, y + bevelY * 0.35, w, h, radius);
  ctx.fillStyle = isFree ? THEME.tileBevelJadeDark : '#4C6460';
  ctx.fill();
  ctx.restore();

  // 2. 2.5D Jade Porcelain Base Bevel (bottom-right depth block)
  drawRoundedRectPath(ctx, x + bevelX, y + bevelY, w, h, radius);
  const bevelGrad = ctx.createLinearGradient(x, y, x + w + bevelX, y + h + bevelY);
  if (isFree) {
    bevelGrad.addColorStop(0, THEME.tileBevelSide);
    bevelGrad.addColorStop(0.55, THEME.tileBevelJade);
    bevelGrad.addColorStop(1, THEME.tileBevelJadeDark);
  } else {
    bevelGrad.addColorStop(0, '#6B827E');
    bevelGrad.addColorStop(1, '#4C635F');
  }
  ctx.fillStyle = bevelGrad;
  ctx.fill();

  // Mid enamel lip between jade base and cream porcelain face
  drawRoundedRectPath(
    ctx,
    x + bevelX * 0.38,
    y + bevelY * 0.38,
    w,
    h,
    radius,
  );
  ctx.fillStyle = isFree ? '#EAE1CE' : '#CBD6D2';
  ctx.fill();

  // 3. Cream Porcelain Face
  drawRoundedRectPath(ctx, x, y, w, h, radius);
  const faceGrad = ctx.createLinearGradient(x, y, x, y + h);
  if (isFree) {
    faceGrad.addColorStop(0, THEME.tileFaceTop);
    faceGrad.addColorStop(1, THEME.tileFaceBottom);
  } else {
    faceGrad.addColorStop(0, THEME.tileBlockedTop);
    faceGrad.addColorStop(1, THEME.tileBlockedBottom);
  }
  ctx.fillStyle = faceGrad;
  ctx.fill();

  // Top porcelain specular gloss
  ctx.save();
  drawRoundedRectPath(ctx, x + 2, y + 2, w - 4, h * 0.24, Math.max(4, radius - 2));
  ctx.fillStyle = isFree
    ? 'rgba(255, 255, 255, 0.65)'
    : 'rgba(255, 255, 255, 0.22)';
  ctx.fill();
  ctx.restore();

  // 4. Main Tile Content (uniform neutral slate ink across all tones — no tone color/badge giveaways)
  //    On-demand Pinyin below Hanzi (in EN / VI / Beginner modes) or strictly centered single label.
  const centerX = x + w / 2;
  const centerY = y + h / 2;
  const primaryInk = isFree ? THEME.inkPrimary : THEME.inkBlocked;
  const secondaryInk = isFree ? THEME.inkSecondary : THEME.inkBlocked;
  const isHanziFace = tile.face === 'hanzi' || tile.face === 'both';
  const showHanziPinyin =
    rc.showPinyin &&
    isHanziFace &&
    rc.learningMode !== 'hanzi-pinyin' &&
    rc.learningMode !== 'pinyin-vietnamese' &&
    Boolean(tile.vocab.pinyin);

  if (showHanziPinyin) {
    const innerPadX = Math.max(7, w * 0.072);
    const maxTextW = Math.max(24, w - innerPadX * 2);
    const charLen = Math.max(1, Array.from(tile.vocab.hanzi).length);
    const baseHanziSize =
      charLen === 1
        ? Math.min(h * 0.38, w * 0.5)
        : charLen === 2
          ? Math.min(h * 0.32, w * 0.4)
          : charLen === 3
            ? Math.min(h * 0.26, w * 0.3)
            : charLen === 4
              ? Math.min(h * 0.23, w * 0.225)
              : Math.min(h * 0.19, w * 0.18);

    ctx.fillStyle = primaryInk;
    drawCenteredTileText(ctx, tile.vocab.hanzi, centerX, centerY - h * 0.12, {
      fontFamily: THEME.fontFamily,
      fontWeight: 700,
      baseFontSize: baseHanziSize,
      minFontSize: 9,
      maxWidth: maxTextW,
      maxHeight: Math.max(18, h * 0.42),
      glyphHeightRatio: 1.08,
      allowWrap: false,
    });

    const pyLen = Math.max(1, tile.vocab.pinyin.length);
    const basePySubSize =
      pyLen >= 13
        ? Math.min(h * 0.125, w * 0.125)
        : pyLen >= 9
          ? Math.min(h * 0.14, w * 0.155)
          : Math.min(h * 0.16, w * 0.185);

    ctx.fillStyle = secondaryInk;
    drawCenteredTileText(ctx, tile.vocab.pinyin, centerX, centerY + h * 0.2, {
      fontFamily: THEME.fontFamily,
      fontWeight: 700,
      baseFontSize: basePySubSize,
      minFontSize: 8,
      maxWidth: maxTextW,
      maxHeight: Math.max(14, h * 0.24),
      glyphHeightRatio: 1.28,
      allowWrap: false,
    });
  } else {
    const singleLabel =
      tile.face === 'english'
        ? tile.vocab.english || tile.vocab.vietnamese || tile.vocab.pinyin || tile.vocab.hanzi
        : tile.face === 'vietnamese'
          ? tile.vocab.vietnamese || tile.vocab.english || tile.vocab.pinyin || tile.vocab.hanzi
          : tile.face === 'pinyin'
            ? tile.vocab.pinyin || tile.vocab.hanzi
            : tile.vocab.hanzi;

    renderSingleTileLabel(
      ctx,
      tile.face,
      singleLabel,
      centerX,
      centerY,
      w,
      h,
      primaryInk,
    );
  }

  // 5. Mismatch Coral Flash Overlay
  if (tile.shakeTimer > 0) {
    drawRoundedRectPath(ctx, x, y, w, h, radius);
    ctx.fillStyle = `rgba(224, 90, 71, ${Math.min(0.32, tile.shakeTimer * 0.9)})`;
    ctx.fill();
  }

  // 6. Tile Border & Selection / Hover / Focus / Hint Halos
  drawRoundedRectPath(ctx, x, y, w, h, radius);
  if (tile.shakeTimer > 0) {
    ctx.strokeStyle = THEME.coralError;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  } else if (isSelected) {
    const pulse = 0.5 + 0.5 * Math.sin(rc.timeSec * 6.5);
    ctx.save();
    ctx.shadowColor = THEME.goldGlow;
    ctx.shadowBlur = 14 + pulse * 10;
    ctx.strokeStyle = THEME.goldGlow;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();

    drawRoundedRectPath(ctx, x - 3, y - 3, w + 6, h + 6, radius + 3);
    ctx.strokeStyle = `rgba(232, 159, 36, ${0.42 + pulse * 0.35})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (isHinted) {
    const pulse = 0.5 + 0.5 * Math.sin(rc.timeSec * 8);
    ctx.save();
    ctx.shadowColor = THEME.jadeGlow;
    ctx.shadowBlur = 12 + pulse * 12;
    ctx.strokeStyle = THEME.jadeGlow;
    ctx.lineWidth = 3.8;
    ctx.stroke();
    ctx.restore();

    drawRoundedRectPath(ctx, x - 4, y - 4, w + 8, h + 8, radius + 4);
    ctx.strokeStyle = `rgba(232, 159, 36, ${0.5 + pulse * 0.45})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else if (isFocused) {
    ctx.strokeStyle = THEME.focusRing;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  } else if (isHovered) {
    ctx.strokeStyle = THEME.goldGlow;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else {
    ctx.strokeStyle = isFree ? THEME.tileBorderOpen : THEME.tileBorderBlocked;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws the entire board, hint guides, luminous match arcs, clearing tile pops,
 * petal particles, and floating score popups.
 */
export function drawBoardScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  rc: BoardRenderContext,
): void {
  drawSunlitBackdrop(ctx, width, height, rc.timeSec);

  // Subtle decorative table shadow under the whole tile formation
  if (rc.tiles.length > 0) {
    // Draw all remaining porcelain tiles in painter's order (bottom -> top)
    for (let i = 0; i < rc.tiles.length; i++) {
      const tile = rc.tiles[i];
      if (!tile.removed) {
        drawPorcelainTile(ctx, tile, rc);
      }
    }
  }

  // Hint connection dashed luminous arc
  if (rc.hintPairIds) {
    const tA = rc.tiles.find((t) => !t.removed && t.id === rc.hintPairIds?.[0]);
    const tB = rc.tiles.find((t) => !t.removed && t.id === rc.hintPairIds?.[1]);
    if (tA && tB) {
      const rA = getTileScreenRect(tA, rc.metrics);
      const rB = getTileScreenRect(tB, rc.metrics);
      const mx = (rA.cx + rB.cx) / 2;
      const my = Math.min(rA.cy, rB.cy) - 48;
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -rc.timeSec * 36;
      ctx.strokeStyle = 'rgba(31, 138, 101, 0.72)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(rA.cx, rA.cy);
      ctx.quadraticCurveTo(mx, my, rB.cx, rB.cy);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Clearing tiles pop-and-glow transition
  for (let i = 0; i < rc.clearingTiles.length; i++) {
    const ct = rc.clearingTiles[i];
    const t = Math.max(0, Math.min(1, ct.life / ct.maxLife));
    const scale = 1 + (1 - t) * 0.24;
    const cx = ct.x + ct.w / 2;
    const cy = ct.y + ct.h / 2 - (1 - t) * 18;
    ctx.save();
    ctx.globalAlpha = t;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    drawRoundedRectPath(ctx, -ct.w / 2, -ct.h / 2, ct.w, ct.h, ct.w * 0.12);
    ctx.fillStyle = '#FFFDF5';
    ctx.fill();
    ctx.strokeStyle = THEME.goldGlow;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    renderSingleTileLabel(
      ctx,
      ct.face,
      ct.label,
      0,
      0,
      ct.w,
      ct.h,
      ct.toneColor,
    );
    ctx.restore();
  }

  // Luminous jade-gold match arcs
  for (let i = 0; i < rc.arcs.length; i++) {
    const arc = rc.arcs[i];
    const t = Math.max(0, Math.min(1, arc.life / arc.maxLife));
    const mx = (arc.x1 + arc.x2) / 2;
    const my = Math.min(arc.y1, arc.y2) - 65;

    ctx.save();
    ctx.globalAlpha = t;
    ctx.shadowColor = THEME.goldGlow;
    ctx.shadowBlur = 16;
    const grad = ctx.createLinearGradient(arc.x1, arc.y1, arc.x2, arc.y2);
    grad.addColorStop(0, THEME.jadeGlow);
    grad.addColorStop(0.5, THEME.goldGlow);
    grad.addColorStop(1, arc.color);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3 + t * 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(arc.x1, arc.y1);
    ctx.quadraticCurveTo(mx, my, arc.x2, arc.y2);
    ctx.stroke();
    ctx.restore();
  }

  // Petal, spark & celebration confetti particles
  for (let i = 0; i < rc.particles.length; i++) {
    const p = rc.particles[i];
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;
    if (p.shape === 'petal') {
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        Math.max(0, p.size),
        Math.max(0, p.size * 0.52),
        0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    } else if (p.shape === 'confetti') {
      ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0, p.size * 0.55), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Floating score & combo popups (clamped cleanly inside portrait & landscape bounds)
  const popClampPad = Math.min(120, width * 0.22);
  for (let i = 0; i < rc.popups.length; i++) {
    const pop = rc.popups[i];
    const alpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
    const clampedX = Math.max(
      popClampPad,
      Math.min(width - popClampPad, pop.x),
    );
    const clampedY = Math.max(56, Math.min(height - 48, pop.y));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 28px ${THEME.fontFamily}`;
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(255, 253, 245, 0.92)';
    ctx.strokeText(pop.text, clampedX, clampedY);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, clampedX, clampedY);
    if (pop.subText) {
      ctx.font = `700 17px ${THEME.fontFamily}`;
      ctx.strokeText(pop.subText, clampedX, clampedY + 26);
      ctx.fillStyle = THEME.inkPrimary;
      ctx.fillText(pop.subText, clampedX, clampedY + 26);
    }
    ctx.restore();
  }
}
