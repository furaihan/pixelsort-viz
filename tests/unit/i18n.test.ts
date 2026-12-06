import { describe, expect, it } from 'vitest';
import { ALGORITHMS } from '../../src/lib/core/sorting/registry';
import type { AlgorithmId } from '../../src/lib/core/sorting/types';
import { EN, ID } from '../../src/lib/i18n/messages';

describe('localization dictionaries', () => {
  it('keep English and Indonesian keys in sync', () => {
    expect(Object.keys(ID).sort()).toEqual(Object.keys(EN).sort());
  });

  it('include name, description, and notes for every registered algorithm', () => {
    for (const id of Object.keys(ALGORITHMS) as AlgorithmId[]) {
      for (const field of ['name', 'description', 'note1', 'note2'] as const) {
        const key = `algorithm.${id}.${field}`;
        expect(Object.prototype.hasOwnProperty.call(EN, key), `missing EN key "${key}"`).toBe(true);
        expect(Object.prototype.hasOwnProperty.call(ID, key), `missing ID key "${key}"`).toBe(true);
      }
    }
  });

  it('include the complete product surface', () => {
    expect(Object.keys(EN)).toEqual(
      expect.arrayContaining([
        'language.label',
        'guide.intro',
        'workload.quadraticWarning',
        'error.fileType',
        'error.presetLoad',
        'presets.title',
        'event.swapDetail',
        'algorithm.radix.description',
        'algorithm.pigeonhole.description',
        'algorithm.tim.description',
      ]),
    );
  });
});
