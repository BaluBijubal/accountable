import { describe, expect, it } from 'vitest';
import { entryLook, isClosed, isOpen, OPEN_STAGES, STAGE, STAGES } from './stages';

describe('stages (ST1)', () => {
  it('gives each stage its usual probability of close', () => {
    expect(STAGES.map((s) => STAGE[s].probability)).toEqual([10, 25, 50, 75, 100, 0]);
  });

  it('counts every stage but Won and Lost as open', () => {
    expect(STAGES.filter(isOpen)).toEqual([...OPEN_STAGES]);
    expect(STAGES.filter(isClosed)).toEqual(['won', 'lost']);
  });
});

describe('the look of a timeline entry (AC4)', () => {
  it('follows the type of a logged entry', () => {
    expect(entryLook('note', 'logged')).toBe('note');
    expect(entryLook('call', 'logged')).toBe('call');
    expect(entryLook('email', 'logged')).toBe('email');
  });

  it('follows the kind of an automatic entry', () => {
    expect(entryLook('note', 'stage_change')).toBe('stage');
    expect(entryLook('note', 'became_customer')).toBe('customer');
  });
});
