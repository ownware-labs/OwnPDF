import { describe, expect, it } from 'vitest';
import { backStep } from './back.ts';

describe('the Back button of a phone', () => {
  const home = { dialog: false, job: false, result: false, tool: null };
  it('closes the nearest thing first', () => {
    expect(backStep({ dialog: true, job: true, result: true, tool: 'merge' })).toBe('close-dialog');
    expect(backStep({ ...home, job: true, tool: 'merge' })).toBe('stop-job');
    expect(backStep({ ...home, result: true, tool: 'merge' })).toBe('to-pages');
    expect(backStep({ ...home, tool: 'merge' })).toBe('home');
    expect(backStep(home)).toBe('leave');
  });
});
