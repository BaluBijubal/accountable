import { describe, expect, it } from 'vitest';
import { initials } from './initials';

const EMAIL = 'maya@example.com';

describe('initials (SH10)', () => {
  it('takes the first letters of the first and last words of a name', () => {
    expect(initials('Maya Chen', EMAIL)).toBe('MC');
    expect(initials('Mary Ann Chen', EMAIL)).toBe('MC');
  });

  it('takes one letter from a one-word name', () => {
    expect(initials('Maya', EMAIL)).toBe('M');
  });

  it('ignores extra spaces and capitalises lowercase', () => {
    expect(initials(' maya  chen ', EMAIL)).toBe('MC');
  });

  it('keeps a hyphenated name as one word', () => {
    expect(initials('Jean-Luc Picard', EMAIL)).toBe('JP');
  });

  it("takes the email's first letter for a person with no display name, whose name is their email", () => {
    expect(initials('sam@example.com', 'sam@example.com')).toBe('S');
    expect(initials('', 'sam@example.com')).toBe('S');
    expect(initials('   ', 'sam@example.com')).toBe('S');
  });

  it('keeps a letter whole when it takes two code units', () => {
    expect(initials('𝓜aya Ørsted', EMAIL)).toBe('𝓜Ø');
  });
});
