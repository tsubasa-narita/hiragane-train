import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALL_TRACE_HIRAGANA,
  BASIC_HIRAGANA,
  SEMI_VOICED_HIRAGANA,
  TRACE_GUIDES,
  VOICED_HIRAGANA,
  getTraceGuide,
} from '../../src/data/trace-guides.js';
import {
  buildGuideMask,
  evaluateTrace,
  normalizeTraceStrokes,
  shouldOfferAssistedPass,
} from '../../src/core/tracing.js';

test('all 46 basic hiragana have valid, bounded guides', () => {
  assert.equal(BASIC_HIRAGANA.length, 46);
  assert.equal(new Set(BASIC_HIRAGANA).size, 46);
  for (const glyph of BASIC_HIRAGANA) {
    const guide = getTraceGuide(glyph);
    assert.equal(guide.glyph, glyph);
    assert.ok(guide.strokes.length >= 1);
    assert.ok(guide.checkpoints.length >= guide.strokes.length);
    for (const point of guide.strokes.flat()) {
      assert.ok(point.x >= 0 && point.x <= 1, `${glyph}: x out of range`);
      assert.ok(point.y >= 0 && point.y <= 1, `${glyph}: y out of range`);
    }
  }
});

test('following every guide passes all four scoring gates', () => {
  for (const glyph of ALL_TRACE_HIRAGANA) {
    const result = evaluateTrace({ glyph, strokes: TRACE_GUIDES[glyph].strokes });
    assert.equal(result.passed, true, `${glyph}: ${JSON.stringify(result.metrics)}`);
    assert.ok(result.metrics.guideCoverage >= 0.60);
    assert.ok(result.metrics.insideRatio >= 0.65);
    assert.ok(result.metrics.checkpointRatio >= 0.70);
    assert.equal(result.metrics.hasMinimumDistance, true);
  }
});

test('all 71 learning glyphs include compositional dakuten and handakuten guides', () => {
  assert.equal(ALL_TRACE_HIRAGANA.length, 71);
  assert.equal(new Set(ALL_TRACE_HIRAGANA).size, 71);
  assert.equal(Object.keys(TRACE_GUIDES).length, 71);

  for (const glyph of VOICED_HIRAGANA) {
    const guide = getTraceGuide(glyph);
    const base = getTraceGuide(guide.derivedFrom);
    assert.equal(guide.mark, 'dakuten');
    assert.equal(guide.strokes.length, base.strokes.length + 2);
    assert.ok(buildGuideMask(glyph).data.some(Boolean));
    assert.equal(evaluateTrace({ glyph, strokes: guide.strokes }).passed, true, glyph);
  }
  for (const glyph of SEMI_VOICED_HIRAGANA) {
    const guide = getTraceGuide(glyph);
    const base = getTraceGuide(guide.derivedFrom);
    assert.equal(guide.mark, 'handakuten');
    assert.equal(guide.strokes.length, base.strokes.length + 1);
    assert.ok(buildGuideMask(glyph).data.some(Boolean));
    assert.equal(evaluateTrace({ glyph, strokes: guide.strokes }).passed, true, glyph);
  }
});

test('omitting the voicing mark does not pass a marked glyph', () => {
  for (const glyph of [...VOICED_HIRAGANA, ...SEMI_VOICED_HIRAGANA]) {
    const guide = getTraceGuide(glyph);
    const base = getTraceGuide(guide.derivedFrom);
    const result = evaluateTrace({ glyph, strokes: base.strokes });
    assert.equal(result.passed, false, glyph);
    assert.ok(result.metrics.checkpointRatio < 1, glyph);
  }
});

test('a scribble outside the character does not pass', () => {
  const result = evaluateTrace({
    glyph: 'あ',
    strokes: [[{ x: 0.02, y: 0.92 }, { x: 0.98, y: 0.92 }, { x: 0.02, y: 0.98 }]],
  });
  assert.equal(result.passed, false);
  assert.ok(result.metrics.outsideRatio > 0.65);
  assert.ok(result.missedRegions.length > 0);
});

test('checkpoint order rejects a reversed guide even when its region is covered', () => {
  const reversed = TRACE_GUIDES['く'].strokes.map((stroke) => [...stroke].reverse()).reverse();
  const result = evaluateTrace({ glyph: 'く', strokes: reversed });
  assert.equal(result.passed, false);
  assert.ok(result.metrics.guideCoverage >= 0.60);
  assert.ok(result.metrics.checkpointRatio < 0.70);
  assert.equal(result.hint, 'start');
});

test('pixel coordinates are safely normalised and clamped', () => {
  const strokes = normalizeTraceStrokes([[{ x: -3, y: 50 }, { x: 250, y: 120 }]], { width: 200, height: 100 });
  assert.deepEqual(strokes, [[
    { x: 0, y: 0.5, t: undefined },
    { x: 1, y: 1, t: undefined },
  ]]);
});

test('guide mask has useful coverage and assisted pass appears only after two tries', () => {
  const mask = buildGuideMask('の', { resolution: 64 });
  assert.equal(mask.data.length, 4096);
  assert.ok(mask.data.reduce((sum, value) => sum + value, 0) > 150);
  const failed = evaluateTrace({ glyph: 'の', strokes: [] });
  assert.equal(shouldOfferAssistedPass(1, failed), false);
  assert.equal(shouldOfferAssistedPass(2, failed), true);
});
