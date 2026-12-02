import { getPracticeCountLimit } from './practice.component';

describe('practice availability limits', () => {
  it('limits selection to the available questions below the backend maximum', () => expect(getPracticeCountLimit(24)).toBe(24));
  it('caps selection at the backend maximum', () => expect(getPracticeCountLimit(180)).toBe(100));
  it('returns zero when no question is available', () => expect(getPracticeCountLimit(0)).toBe(0));
  it('does not allow a negative maximum', () => expect(getPracticeCountLimit(-5)).toBe(0));
});
