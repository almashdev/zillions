import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { torontoOffset } from '@/server/email';

describe('quiet hours of news (REQ-051)', () => {
  it('follows the clock of Toronto in winter and in summer', () => {
    expect(torontoOffset(Date.parse('2027-01-15T12:00:00.250Z'))).toBe(-300);
    expect(torontoOffset(Date.parse('2027-07-15T12:00:00.750Z'))).toBe(-240);
  });
});
