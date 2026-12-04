import type { SortContext } from '../instrumentation';
import type { SortGenerator } from '../types';

/**
 * Pigeonhole Sort over the target-index keys. One pigeonhole per key in the
 * range is filled with the tiles that belong to it, then the holes are walked
 * in key order and their tiles written back. Because the keys are exactly
 * 0..n-1, the range N equals n and every hole holds exactly one tile.
 *
 * Unlike Counting Sort, which stores counts and computes each destination,
 * this moves every tile twice: once into its hole, once out to its final slot.
 * Non-comparison, O(n + N) time, O(n + N) space, stable.
 */
export function* pigeonholeSort(ctx: SortContext): SortGenerator {
  const n = ctx.n;
  if (n < 2) {
    if (n === 1) ctx.mark([0], 'sorted');
    return;
  }

  const holes = new Uint32Array(n);

  ctx.pass('pass.distributeHoles', { count: n });
  for (let i = 0; i < n; i += 1) {
    const key = ctx.read(i);
    ctx.writeAux(holes, key, key);
    if (ctx.tick()) yield;
  }

  ctx.pass('pass.gatherHoles');
  for (let hole = 0; hole < n; hole += 1) {
    ctx.write(hole, ctx.readAux(holes, hole));
    if (ctx.tick()) yield;
  }

  ctx.mark([0], 'sorted', [0, n]);
}
