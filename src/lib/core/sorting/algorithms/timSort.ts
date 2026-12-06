import type { SortContext } from '../instrumentation';
import type { SortGenerator } from '../types';

const MIN_MERGE = 32;
const MIN_GALLOP = 7;

interface Run {
  base: number;
  len: number;
}

interface GallopState {
  minGallop: number;
}

/**
 * Timsort (natural runs + binary insertion sort + balanced merge stack +
 * galloping mode). Adaptive, stable, O(n) best / O(n log n) average and worst,
 * O(n) auxiliary space.
 */
export function* timSort(ctx: SortContext): SortGenerator {
  const n = ctx.n;
  if (n < 2) {
    if (n === 1) ctx.mark([0], 'sorted');
    return;
  }

  if (n < MIN_MERGE) {
    const initRunLen = yield* countRunAndMakeAscending(ctx, 0, n);
    yield* binarySort(ctx, 0, n, initRunLen);
    ctx.mark([0], 'sorted', [0, n]);
    return;
  }

  const temp = new Uint32Array(n);
  const minRun = minRunLength(n);
  const stack: Run[] = [];
  const state: GallopState = { minGallop: MIN_GALLOP };

  let lo = 0;
  let remaining = n;

  while (remaining > 0) {
    let runLen = yield* countRunAndMakeAscending(ctx, lo, n);

    if (runLen < minRun) {
      const force = remaining <= minRun ? remaining : minRun;
      yield* binarySort(ctx, lo, lo + force, lo + runLen);
      runLen = force;
    }

    stack.push({ base: lo, len: runLen });
    yield* mergeCollapse(ctx, temp, stack, state);

    lo += runLen;
    remaining -= runLen;
  }

  yield* mergeForceCollapse(ctx, temp, stack, state);
  ctx.mark([0], 'sorted', [0, n]);
}

function minRunLength(n: number): number {
  let r = 0;
  let remaining = n;
  while (remaining >= MIN_MERGE) {
    r |= remaining & 1;
    remaining >>>= 1;
  }
  return remaining + r;
}

function* countRunAndMakeAscending(
  ctx: SortContext,
  lo: number,
  hi: number,
): Generator<void, number, void> {
  if (lo + 1 >= hi) return 1;

  ctx.pass('pass.timFindRun', { start: lo });
  ctx.mark([lo], 'active', [lo, hi]);

  let runHi = lo + 1;
  const descending = ctx.compare(runHi, lo) < 0;
  runHi += 1;
  if (ctx.tick()) yield;

  if (descending) {
    while (runHi < hi && ctx.compare(runHi, runHi - 1) < 0) {
      runHi += 1;
      if (ctx.tick()) yield;
    }
    ctx.pass('pass.timReverseRun', { start: lo, end: runHi - 1 });
    yield* reverseRange(ctx, lo, runHi);
  } else {
    while (runHi < hi && ctx.compare(runHi, runHi - 1) >= 0) {
      runHi += 1;
      if (ctx.tick()) yield;
    }
  }

  return runHi - lo;
}

function* reverseRange(ctx: SortContext, lo: number, hi: number): SortGenerator {
  let left = lo;
  let right = hi - 1;
  while (left < right) {
    ctx.swap(left, right);
    left += 1;
    right -= 1;
    if (ctx.tick()) yield;
  }
}

function* binarySort(ctx: SortContext, lo: number, hi: number, start: number): SortGenerator {
  if (start >= hi) return;

  ctx.pass('pass.timSortRun', { start: lo, end: hi - 1 });
  ctx.mark([start], 'active', [lo, hi]);

  for (let i = start; i < hi; i += 1) {
    const pivot = ctx.read(i);
    let left = lo;
    let right = i;

    while (left < right) {
      const mid = (left + right) >>> 1;
      if (ctx.compareValue(mid, pivot) <= 0) {
        left = mid + 1;
      } else {
        right = mid;
      }
      if (ctx.tick()) yield;
    }

    for (let j = i; j > left; j -= 1) {
      ctx.write(j, ctx.read(j - 1));
      if (ctx.tick()) yield;
    }

    if (left !== i) {
      ctx.write(left, pivot);
    }
    if (ctx.tick()) yield;
  }
}

function* mergeCollapse(
  ctx: SortContext,
  temp: Uint32Array,
  stack: Run[],
  state: GallopState,
): SortGenerator {
  while (stack.length > 1) {
    let n = stack.length - 2;
    if (
      (n > 0 && stack[n - 1].len <= stack[n].len + stack[n + 1].len) ||
      (n > 1 && stack[n - 2].len <= stack[n - 1].len + stack[n].len)
    ) {
      if (stack[n - 1].len < stack[n + 1].len) {
        n -= 1;
      }
      yield* mergeAt(ctx, temp, stack, n, state);
    } else if (stack[n].len <= stack[n + 1].len) {
      yield* mergeAt(ctx, temp, stack, n, state);
    } else {
      break;
    }
  }
}

function* mergeForceCollapse(
  ctx: SortContext,
  temp: Uint32Array,
  stack: Run[],
  state: GallopState,
): SortGenerator {
  while (stack.length > 1) {
    let n = stack.length - 2;
    if (n > 0 && stack[n - 1].len < stack[n + 1].len) {
      n -= 1;
    }
    yield* mergeAt(ctx, temp, stack, n, state);
  }
}

function* mergeAt(
  ctx: SortContext,
  temp: Uint32Array,
  stack: Run[],
  i: number,
  state: GallopState,
): SortGenerator {
  let base1 = stack[i].base;
  let len1 = stack[i].len;
  const base2 = stack[i + 1].base;
  let len2 = stack[i + 1].len;

  stack[i] = { base: base1, len: len1 + len2 };
  if (i === stack.length - 3) {
    stack[i + 1] = stack[i + 2];
  }
  stack.pop();

  if (ctx.compare(base1 + len1 - 1, base2) <= 0) {
    ctx.pass('pass.timOrderedRuns', { start: base1, end: base2 + len2 - 1 });
    if (ctx.tick()) yield;
    return;
  }

  ctx.pass('pass.merge', { start: base1, end: base2 + len2 - 1 });
  ctx.mark([base1], 'active', [base1, base2 + len2]);

  const first2 = ctx.read(base2);
  const k = yield* gallopRightMain(ctx, first2, base1, len1, 0);
  base1 += k;
  len1 -= k;
  if (len1 === 0) return;

  const last1 = ctx.read(base1 + len1 - 1);
  len2 = yield* gallopLeftMain(ctx, last1, base2, len2, len2 - 1);
  if (len2 === 0) return;

  if (len1 <= len2) {
    yield* mergeLo(ctx, temp, base1, len1, base2, len2, state);
  } else {
    yield* mergeHi(ctx, temp, base1, len1, base2, len2, state);
  }
}

function* gallopLeftMain(
  ctx: SortContext,
  key: number,
  base: number,
  len: number,
  hint: number,
): Generator<void, number, void> {
  let lastOfs = 0;
  let ofs = 1;

  if (ctx.compareValue(base + hint, key) < 0) {
    const maxOfs = len - hint;
    while (ofs < maxOfs) {
      const cmp = ctx.compareValue(base + hint + ofs, key);
      if (ctx.tick()) yield;
      if (cmp >= 0) break;
      lastOfs = ofs;
      ofs = (ofs << 1) + 1;
      if (ofs <= 0) ofs = maxOfs;
    }
    if (ofs > maxOfs) ofs = maxOfs;
    lastOfs += hint;
    ofs += hint;
  } else {
    const maxOfs = hint + 1;
    while (ofs < maxOfs) {
      const cmp = ctx.compareValue(base + hint - ofs, key);
      if (ctx.tick()) yield;
      if (cmp < 0) break;
      lastOfs = ofs;
      ofs = (ofs << 1) + 1;
      if (ofs <= 0) ofs = maxOfs;
    }
    if (ofs > maxOfs) ofs = maxOfs;
    const tmp = lastOfs;
    lastOfs = hint - ofs;
    ofs = hint - tmp;
  }
  if (ctx.tick()) yield;

  lastOfs += 1;
  while (lastOfs < ofs) {
    const mid = lastOfs + ((ofs - lastOfs) >>> 1);
    if (ctx.compareValue(base + mid, key) < 0) {
      lastOfs = mid + 1;
    } else {
      ofs = mid;
    }
    if (ctx.tick()) yield;
  }

  return ofs;
}

function* gallopRightMain(
  ctx: SortContext,
  key: number,
  base: number,
  len: number,
  hint: number,
): Generator<void, number, void> {
  let ofs = 1;
  let lastOfs = 0;

  if (ctx.compareValue(base + hint, key) > 0) {
    const maxOfs = hint + 1;
    while (ofs < maxOfs) {
      const cmp = ctx.compareValue(base + hint - ofs, key);
      if (ctx.tick()) yield;
      if (cmp <= 0) break;
      lastOfs = ofs;
      ofs = (ofs << 1) + 1;
      if (ofs <= 0) ofs = maxOfs;
    }
    if (ofs > maxOfs) ofs = maxOfs;
    const tmp = lastOfs;
    lastOfs = hint - ofs;
    ofs = hint - tmp;
  } else {
    const maxOfs = len - hint;
    while (ofs < maxOfs) {
      const cmp = ctx.compareValue(base + hint + ofs, key);
      if (ctx.tick()) yield;
      if (cmp > 0) break;
      lastOfs = ofs;
      ofs = (ofs << 1) + 1;
      if (ofs <= 0) ofs = maxOfs;
    }
    if (ofs > maxOfs) ofs = maxOfs;
    lastOfs += hint;
    ofs += hint;
  }
  if (ctx.tick()) yield;

  lastOfs += 1;
  while (lastOfs < ofs) {
    const mid = lastOfs + ((ofs - lastOfs) >>> 1);
    if (ctx.compareValue(base + mid, key) > 0) {
      ofs = mid;
    } else {
      lastOfs = mid + 1;
    }
    if (ctx.tick()) yield;
  }

  return ofs;
}

function* gallopLeftAux(
  ctx: SortContext,
  temp: Uint32Array,
  key: number,
  keyIdx: number,
  base: number,
  len: number,
  hint: number,
): Generator<void, number, void> {
  let lastOfs = 0;
  let ofs = 1;

  const hintVal = ctx.readAux(temp, base + hint);
  if (ctx.compareValues(hintVal, key, base + hint, keyIdx, true) < 0) {
    const maxOfs = len - hint;
    while (ofs < maxOfs) {
      const val = ctx.readAux(temp, base + hint + ofs);
      const cmp = ctx.compareValues(val, key, base + hint + ofs, keyIdx, true);
      if (ctx.tick()) yield;
      if (cmp >= 0) break;
      lastOfs = ofs;
      ofs = (ofs << 1) + 1;
      if (ofs <= 0) ofs = maxOfs;
    }
    if (ofs > maxOfs) ofs = maxOfs;
    lastOfs += hint;
    ofs += hint;
  } else {
    const maxOfs = hint + 1;
    while (ofs < maxOfs) {
      const val = ctx.readAux(temp, base + hint - ofs);
      const cmp = ctx.compareValues(val, key, base + hint - ofs, keyIdx, true);
      if (ctx.tick()) yield;
      if (cmp < 0) break;
      lastOfs = ofs;
      ofs = (ofs << 1) + 1;
      if (ofs <= 0) ofs = maxOfs;
    }
    if (ofs > maxOfs) ofs = maxOfs;
    const tmp = lastOfs;
    lastOfs = hint - ofs;
    ofs = hint - tmp;
  }
  if (ctx.tick()) yield;

  lastOfs += 1;
  while (lastOfs < ofs) {
    const mid = lastOfs + ((ofs - lastOfs) >>> 1);
    const val = ctx.readAux(temp, base + mid);
    if (ctx.compareValues(val, key, base + mid, keyIdx, true) < 0) {
      lastOfs = mid + 1;
    } else {
      ofs = mid;
    }
    if (ctx.tick()) yield;
  }

  return ofs;
}

function* gallopRightAux(
  ctx: SortContext,
  temp: Uint32Array,
  key: number,
  keyIdx: number,
  base: number,
  len: number,
  hint: number,
): Generator<void, number, void> {
  let ofs = 1;
  let lastOfs = 0;

  const hintVal = ctx.readAux(temp, base + hint);
  if (ctx.compareValues(hintVal, key, base + hint, keyIdx, true) > 0) {
    const maxOfs = hint + 1;
    while (ofs < maxOfs) {
      const val = ctx.readAux(temp, base + hint - ofs);
      const cmp = ctx.compareValues(val, key, base + hint - ofs, keyIdx, true);
      if (ctx.tick()) yield;
      if (cmp <= 0) break;
      lastOfs = ofs;
      ofs = (ofs << 1) + 1;
      if (ofs <= 0) ofs = maxOfs;
    }
    if (ofs > maxOfs) ofs = maxOfs;
    const tmp = lastOfs;
    lastOfs = hint - ofs;
    ofs = hint - tmp;
  } else {
    const maxOfs = len - hint;
    while (ofs < maxOfs) {
      const val = ctx.readAux(temp, base + hint + ofs);
      const cmp = ctx.compareValues(val, key, base + hint + ofs, keyIdx, true);
      if (ctx.tick()) yield;
      if (cmp > 0) break;
      lastOfs = ofs;
      ofs = (ofs << 1) + 1;
      if (ofs <= 0) ofs = maxOfs;
    }
    if (ofs > maxOfs) ofs = maxOfs;
    lastOfs += hint;
    ofs += hint;
  }
  if (ctx.tick()) yield;

  lastOfs += 1;
  while (lastOfs < ofs) {
    const mid = lastOfs + ((ofs - lastOfs) >>> 1);
    const val = ctx.readAux(temp, base + mid);
    if (ctx.compareValues(val, key, base + mid, keyIdx, true) > 0) {
      ofs = mid;
    } else {
      lastOfs = mid + 1;
    }
    if (ctx.tick()) yield;
  }

  return ofs;
}

function* mergeLo(
  ctx: SortContext,
  temp: Uint32Array,
  base1: number,
  len1: number,
  base2: number,
  len2: number,
  state: GallopState,
): SortGenerator {
  for (let i = 0; i < len1; i += 1) {
    ctx.writeAux(temp, base1 + i, ctx.read(base1 + i));
    if (ctx.tick()) yield;
  }

  let cursor1 = base1;
  let cursor2 = base2;
  let dest = base1;
  let rem1 = len1;
  let rem2 = len2;

  ctx.write(dest, ctx.read(cursor2));
  dest += 1;
  cursor2 += 1;
  rem2 -= 1;
  if (ctx.tick()) yield;

  if (rem2 === 0) {
    for (let i = 0; i < rem1; i += 1) {
      ctx.write(dest + i, ctx.readAux(temp, cursor1 + i));
      if (ctx.tick()) yield;
    }
    return;
  }

  if (rem1 === 1) {
    for (let i = 0; i < rem2; i += 1) {
      ctx.write(dest + i, ctx.read(cursor2 + i));
      if (ctx.tick()) yield;
    }
    ctx.write(dest + rem2, ctx.readAux(temp, cursor1));
    if (ctx.tick()) yield;
    return;
  }

  let minGallop = state.minGallop;

  outer: while (true) {
    let count1 = 0;
    let count2 = 0;

    do {
      const v1 = ctx.readAux(temp, cursor1);
      const v2 = ctx.read(cursor2);
      if (ctx.compareValues(v2, v1, cursor2, cursor1, true) < 0) {
        ctx.write(dest, v2);
        dest += 1;
        cursor2 += 1;
        count2 += 1;
        count1 = 0;
        rem2 -= 1;
        if (ctx.tick()) yield;
        if (rem2 === 0) break outer;
      } else {
        ctx.write(dest, v1);
        dest += 1;
        cursor1 += 1;
        count1 += 1;
        count2 = 0;
        rem1 -= 1;
        if (ctx.tick()) yield;
        if (rem1 === 1) break outer;
      }
    } while ((count1 | count2) < minGallop);

    ctx.pass('pass.timGalloping');

    do {
      count1 = yield* gallopRightAux(ctx, temp, ctx.read(cursor2), cursor2, cursor1, rem1, 0);
      if (count1 !== 0) {
        for (let i = 0; i < count1; i += 1) {
          ctx.write(dest + i, ctx.readAux(temp, cursor1 + i));
          if (ctx.tick()) yield;
        }
        dest += count1;
        cursor1 += count1;
        rem1 -= count1;
        if (rem1 <= 1) break outer;
      }
      ctx.write(dest, ctx.read(cursor2));
      dest += 1;
      cursor2 += 1;
      rem2 -= 1;
      if (ctx.tick()) yield;
      if (rem2 === 0) break outer;

      count2 = yield* gallopLeftMain(ctx, ctx.readAux(temp, cursor1), cursor2, rem2, 0);
      if (count2 !== 0) {
        for (let i = 0; i < count2; i += 1) {
          ctx.write(dest + i, ctx.read(cursor2 + i));
          if (ctx.tick()) yield;
        }
        dest += count2;
        cursor2 += count2;
        rem2 -= count2;
        if (rem2 === 0) break outer;
      }
      ctx.write(dest, ctx.readAux(temp, cursor1));
      dest += 1;
      cursor1 += 1;
      rem1 -= 1;
      if (ctx.tick()) yield;
      if (rem1 === 1) break outer;

      minGallop -= 1;
    } while (count1 >= MIN_GALLOP || count2 >= MIN_GALLOP);

    if (minGallop < 0) minGallop = 0;
    minGallop += 2;
  }

  state.minGallop = minGallop < 1 ? 1 : minGallop;

  if (rem1 === 1) {
    for (let i = 0; i < rem2; i += 1) {
      ctx.write(dest + i, ctx.read(cursor2 + i));
      if (ctx.tick()) yield;
    }
    ctx.write(dest + rem2, ctx.readAux(temp, cursor1));
    if (ctx.tick()) yield;
  } else if (rem2 === 0) {
    for (let i = 0; i < rem1; i += 1) {
      ctx.write(dest + i, ctx.readAux(temp, cursor1 + i));
      if (ctx.tick()) yield;
    }
  }
}

function* mergeHi(
  ctx: SortContext,
  temp: Uint32Array,
  base1: number,
  len1: number,
  base2: number,
  len2: number,
  state: GallopState,
): SortGenerator {
  for (let i = 0; i < len2; i += 1) {
    ctx.writeAux(temp, base2 + i, ctx.read(base2 + i));
    if (ctx.tick()) yield;
  }

  let cursor1 = base1 + len1 - 1;
  let cursor2 = base2 + len2 - 1;
  let dest = base2 + len2 - 1;
  let rem1 = len1;
  let rem2 = len2;

  ctx.write(dest, ctx.read(cursor1));
  dest -= 1;
  cursor1 -= 1;
  rem1 -= 1;
  if (ctx.tick()) yield;

  if (rem1 === 0) {
    for (let i = 0; i < rem2; i += 1) {
      ctx.write(dest - i, ctx.readAux(temp, cursor2 - i));
      if (ctx.tick()) yield;
    }
    return;
  }

  if (rem2 === 1) {
    for (let i = 0; i < rem1; i += 1) {
      ctx.write(dest - i, ctx.read(cursor1 - i));
      if (ctx.tick()) yield;
    }
    ctx.write(dest - rem1, ctx.readAux(temp, cursor2));
    if (ctx.tick()) yield;
    return;
  }

  let minGallop = state.minGallop;

  outer: while (true) {
    let count1 = 0;
    let count2 = 0;

    do {
      const v1 = ctx.read(cursor1);
      const v2 = ctx.readAux(temp, cursor2);
      if (ctx.compareValues(v2, v1, cursor2, cursor1, true) < 0) {
        ctx.write(dest, v1);
        dest -= 1;
        cursor1 -= 1;
        count1 += 1;
        count2 = 0;
        rem1 -= 1;
        if (ctx.tick()) yield;
        if (rem1 === 0) break outer;
      } else {
        ctx.write(dest, v2);
        dest -= 1;
        cursor2 -= 1;
        count2 += 1;
        count1 = 0;
        rem2 -= 1;
        if (ctx.tick()) yield;
        if (rem2 === 1) break outer;
      }
    } while ((count1 | count2) < minGallop);

    ctx.pass('pass.timGalloping');

    do {
      count1 =
        rem1 - (yield* gallopRightMain(ctx, ctx.readAux(temp, cursor2), base1, rem1, rem1 - 1));
      if (count1 !== 0) {
        for (let i = 0; i < count1; i += 1) {
          ctx.write(dest - i, ctx.read(cursor1 - i));
          if (ctx.tick()) yield;
        }
        dest -= count1;
        cursor1 -= count1;
        rem1 -= count1;
        if (rem1 === 0) break outer;
      }
      ctx.write(dest, ctx.readAux(temp, cursor2));
      dest -= 1;
      cursor2 -= 1;
      rem2 -= 1;
      if (ctx.tick()) yield;
      if (rem2 === 1) break outer;

      count2 =
        rem2 - (yield* gallopLeftAux(ctx, temp, ctx.read(cursor1), cursor1, base2, rem2, rem2 - 1));
      if (count2 !== 0) {
        for (let i = 0; i < count2; i += 1) {
          ctx.write(dest - i, ctx.readAux(temp, cursor2 - i));
          if (ctx.tick()) yield;
        }
        dest -= count2;
        cursor2 -= count2;
        rem2 -= count2;
        if (rem2 <= 1) break outer;
      }
      ctx.write(dest, ctx.read(cursor1));
      dest -= 1;
      cursor1 -= 1;
      rem1 -= 1;
      if (ctx.tick()) yield;
      if (rem1 === 0) break outer;

      minGallop -= 1;
    } while (count1 >= MIN_GALLOP || count2 >= MIN_GALLOP);

    if (minGallop < 0) minGallop = 0;
    minGallop += 2;
  }

  state.minGallop = minGallop < 1 ? 1 : minGallop;

  if (rem2 === 1) {
    for (let i = 0; i < rem1; i += 1) {
      ctx.write(dest - i, ctx.read(cursor1 - i));
      if (ctx.tick()) yield;
    }
    ctx.write(dest - rem1, ctx.readAux(temp, cursor2));
    if (ctx.tick()) yield;
  } else if (rem1 === 0) {
    for (let i = 0; i < rem2; i += 1) {
      ctx.write(dest - i, ctx.readAux(temp, cursor2 - i));
      if (ctx.tick()) yield;
    }
  }
}
