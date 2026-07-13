import { getTraceGuide } from '../data/trace-guides.js';

export const DEFAULT_TRACE_THRESHOLDS = Object.freeze({
  guideCoverage: 0.60,
  insideRatio: 0.65,
  checkpointRatio: 0.70,
  markCheckpointRatio: 0.70,
  startDistance: 0.14,
  traceWidth: 0.085,
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function assertResolution(resolution) {
  if (!Number.isInteger(resolution) || resolution < 32 || resolution > 512) {
    throw new RangeError('resolution must be an integer from 32 to 512');
  }
}

export function normalizeTraceStrokes(strokes, bounds = { width: 1, height: 1 }) {
  if (!Array.isArray(strokes)) return [];
  const width = Number(bounds.width) || 1;
  const height = Number(bounds.height) || 1;
  return strokes
    .filter(Array.isArray)
    .map((stroke) => stroke
      .filter((point) => Number.isFinite(point?.x) && Number.isFinite(point?.y))
      .map((point) => ({
        x: clamp(point.x / width, 0, 1),
        y: clamp(point.y / height, 0, 1),
        t: Number.isFinite(point.t) ? point.t : undefined,
      })))
    .filter((stroke) => stroke.length > 0);
}

export function traceDistance(strokes) {
  return strokes.reduce((total, stroke) => total + stroke.slice(1)
    .reduce((sum, point, index) => sum + distance(stroke[index], point), 0), 0);
}

function sampleSegment(a, b, spacing, callback) {
  const length = distance(a, b);
  const count = Math.max(1, Math.ceil(length / spacing));
  for (let index = 0; index <= count; index += 1) {
    const ratio = index / count;
    callback({ x: a.x + ((b.x - a.x) * ratio), y: a.y + ((b.y - a.y) * ratio) });
  }
}

export function sampleStrokes(strokes, spacing = 0.008) {
  const samples = [];
  for (const stroke of strokes) {
    if (stroke.length === 1) samples.push(stroke[0]);
    for (let index = 1; index < stroke.length; index += 1) {
      sampleSegment(stroke[index - 1], stroke[index], spacing, (point) => samples.push(point));
    }
  }
  return samples;
}

function makeMask(resolution) {
  assertResolution(resolution);
  return { width: resolution, height: resolution, data: new Uint8Array(resolution * resolution) };
}

function paintCircle(mask, point, radius) {
  const pixelRadius = Math.max(1, radius * Math.min(mask.width, mask.height));
  const centreX = point.x * (mask.width - 1);
  const centreY = point.y * (mask.height - 1);
  const minX = Math.max(0, Math.floor(centreX - pixelRadius));
  const maxX = Math.min(mask.width - 1, Math.ceil(centreX + pixelRadius));
  const minY = Math.max(0, Math.floor(centreY - pixelRadius));
  const maxY = Math.min(mask.height - 1, Math.ceil(centreY + pixelRadius));
  const squaredRadius = pixelRadius ** 2;
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (((x - centreX) ** 2) + ((y - centreY) ** 2) <= squaredRadius) {
        mask.data[(y * mask.width) + x] = 1;
      }
    }
  }
}

export function rasterizeStrokes(strokes, { resolution = 96, width = 0.085 } = {}) {
  const mask = makeMask(resolution);
  const samples = sampleStrokes(strokes, 0.45 / resolution);
  for (const point of samples) paintCircle(mask, point, width / 2);
  return mask;
}

export function buildGuideMask(guideOrGlyph, { resolution = 96, width } = {}) {
  const guide = typeof guideOrGlyph === 'string' ? getTraceGuide(guideOrGlyph) : guideOrGlyph;
  if (!guide) throw new Error(`No trace guide for ${String(guideOrGlyph)}`);
  return rasterizeStrokes(guide.strokes, {
    resolution,
    width: width ?? guide.guideWidth ?? 0.105,
  });
}

/**
 * Rasterises the exact glyph shown by a Canvas UI. This is optional because
 * deterministic scoring can use buildGuideMask; it is useful when a view wants
 * to highlight uncovered portions of the displayed textbook glyph.
 */
export function rasterizeGlyphMask(glyph, {
  resolution = 192,
  fontFamily = '"BIZ UDPGothic", "Yu Gothic", sans-serif',
  fontWeight = 700,
  threshold = 36,
  canvasFactory,
} = {}) {
  assertResolution(resolution);
  const canvas = canvasFactory?.(resolution, resolution)
    ?? (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(resolution, resolution) : null)
    ?? (typeof document !== 'undefined' ? document.createElement('canvas') : null);
  if (!canvas) throw new Error('Canvas is not available; pass canvasFactory or use buildGuideMask');
  canvas.width = resolution;
  canvas.height = resolution;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('2D canvas context is unavailable');
  context.clearRect(0, 0, resolution, resolution);
  context.fillStyle = '#000';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `${fontWeight} ${Math.round(resolution * 0.78)}px ${fontFamily}`;
  context.fillText(glyph, resolution / 2, resolution * 0.53);
  const pixels = context.getImageData(0, 0, resolution, resolution).data;
  const mask = makeMask(resolution);
  for (let index = 0; index < mask.data.length; index += 1) {
    mask.data[index] = pixels[(index * 4) + 3] >= threshold ? 1 : 0;
  }
  return mask;
}

function validateMask(mask) {
  if (!mask || !Number.isInteger(mask.width) || !Number.isInteger(mask.height)
    || mask.data?.length !== mask.width * mask.height) {
    throw new TypeError('mask must contain width, height and matching data');
  }
}

function maskValue(mask, point) {
  const x = clamp(Math.round(point.x * (mask.width - 1)), 0, mask.width - 1);
  const y = clamp(Math.round(point.y * (mask.height - 1)), 0, mask.height - 1);
  return mask.data[(y * mask.width) + x] ? 1 : 0;
}

function maskCoverage(guideMask, traceMask) {
  validateMask(guideMask);
  validateMask(traceMask);
  if (guideMask.width !== traceMask.width || guideMask.height !== traceMask.height) {
    throw new RangeError('guide and trace masks must have the same dimensions');
  }
  let guidePixels = 0;
  let coveredPixels = 0;
  for (let index = 0; index < guideMask.data.length; index += 1) {
    if (!guideMask.data[index]) continue;
    guidePixels += 1;
    if (traceMask.data[index]) coveredPixels += 1;
  }
  return guidePixels ? coveredPixels / guidePixels : 0;
}

function checkpointProgress(strokes, checkpoints) {
  const samples = sampleStrokes(strokes, 0.006);
  let nextIndex = 0;
  for (const point of samples) {
    const checkpoint = checkpoints[nextIndex];
    if (!checkpoint) break;
    if (distance(point, checkpoint) <= checkpoint.radius) nextIndex += 1;
  }
  return {
    hitCount: nextIndex,
    ratio: checkpoints.length ? nextIndex / checkpoints.length : 1,
    next: checkpoints[nextIndex] ?? null,
  };
}

function missingRegions(guideMask, traceMask, limit = 6) {
  const cellCount = 6;
  const cells = [];
  for (let row = 0; row < cellCount; row += 1) {
    for (let column = 0; column < cellCount; column += 1) {
      let guide = 0;
      let missed = 0;
      const x0 = Math.floor((column / cellCount) * guideMask.width);
      const x1 = Math.floor(((column + 1) / cellCount) * guideMask.width);
      const y0 = Math.floor((row / cellCount) * guideMask.height);
      const y1 = Math.floor(((row + 1) / cellCount) * guideMask.height);
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const index = (y * guideMask.width) + x;
          if (!guideMask.data[index]) continue;
          guide += 1;
          if (!traceMask.data[index]) missed += 1;
        }
      }
      if (guide && missed / guide >= 0.35) {
        cells.push({ x: (column + 0.5) / cellCount, y: (row + 0.5) / cellCount, weight: missed });
      }
    }
  }
  return cells.sort((a, b) => b.weight - a.weight).slice(0, limit);
}

function makeHint(metrics, thresholds) {
  if (!metrics.startsNearGuide) return 'start';
  if (metrics.insideRatio < thresholds.insideRatio) return 'stay-on-guide';
  if (metrics.checkpointRatio < thresholds.checkpointRatio) return 'follow-order';
  if (metrics.markCheckpointRatio < thresholds.markCheckpointRatio) return 'trace-missing-part';
  if (metrics.guideCoverage < thresholds.guideCoverage) return 'trace-missing-part';
  if (!metrics.hasMinimumDistance) return 'trace-a-little-more';
  return 'great';
}

export function evaluateTrace({
  glyph,
  guide: suppliedGuide,
  strokes,
  bounds = { width: 1, height: 1 },
  guideMask: suppliedMask,
  resolution = 96,
  thresholds: overrides = {},
} = {}) {
  const guide = suppliedGuide ?? getTraceGuide(glyph);
  if (!guide) throw new Error(`No trace guide for ${String(glyph)}`);
  const thresholds = { ...DEFAULT_TRACE_THRESHOLDS, ...overrides };
  const normalised = normalizeTraceStrokes(strokes, bounds);
  const samples = sampleStrokes(normalised, 0.006);
  const guideMask = suppliedMask ?? buildGuideMask(guide, { resolution });
  validateMask(guideMask);
  const traceMask = rasterizeStrokes(normalised, {
    resolution: guideMask.width,
    width: thresholds.traceWidth,
  });
  const checkpoints = checkpointProgress(normalised, guide.checkpoints);
  const markCheckpointStart = guide.mark
    ? guide.checkpoints.findIndex((checkpoint) => checkpoint.strokeIndex >= guide.baseStrokeCount)
    : -1;
  const markCheckpointTotal = markCheckpointStart >= 0
    ? guide.checkpoints.length - markCheckpointStart
    : 0;
  const markCheckpointsHit = markCheckpointStart >= 0
    ? clamp(checkpoints.hitCount - markCheckpointStart, 0, markCheckpointTotal)
    : 0;
  const drawnDistance = traceDistance(normalised);
  const expectedDistance = traceDistance(guide.strokes);
  const insideCount = samples.reduce((sum, point) => sum + maskValue(guideMask, point), 0);
  const insideRatio = samples.length ? insideCount / samples.length : 0;
  const firstPoint = normalised[0]?.[0];
  const startDistance = firstPoint ? distance(firstPoint, guide.start) : Infinity;
  const hasMinimumDistance = drawnDistance >= expectedDistance * (guide.minimumDistanceRatio ?? 0.62);
  const metrics = {
    guideCoverage: maskCoverage(guideMask, traceMask),
    insideRatio,
    outsideRatio: 1 - insideRatio,
    checkpointRatio: checkpoints.ratio,
    markCheckpointRatio: markCheckpointTotal ? markCheckpointsHit / markCheckpointTotal : 1,
    markCheckpointsHit,
    markCheckpointsTotal: markCheckpointTotal,
    checkpointsHit: checkpoints.hitCount,
    checkpointsTotal: guide.checkpoints.length,
    nextCheckpoint: checkpoints.next,
    drawnDistance,
    expectedDistance,
    hasMinimumDistance,
    startDistance,
    startsNearGuide: startDistance <= thresholds.startDistance,
  };
  const passed = metrics.guideCoverage >= thresholds.guideCoverage
    && metrics.insideRatio >= thresholds.insideRatio
    && metrics.checkpointRatio >= thresholds.checkpointRatio
    && metrics.markCheckpointRatio >= thresholds.markCheckpointRatio
    && metrics.hasMinimumDistance;

  return {
    passed,
    metrics,
    hint: makeHint(metrics, thresholds),
    missedRegions: passed ? [] : missingRegions(guideMask, traceMask),
    thresholds,
  };
}

export function shouldOfferAssistedPass(attempts, result) {
  return Number(attempts) >= 2 && result && !result.passed;
}
