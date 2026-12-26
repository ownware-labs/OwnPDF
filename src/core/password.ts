import { Problem } from './errors.ts';

/** Nobody can see a new password while they type it, so they enter it twice. */
export function mustRepeat(password: string, repeat: string): void {
  if (password !== repeat) throw new Problem('password-mismatch');
}
