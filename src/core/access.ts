import type { Guard } from './types.ts';

export interface Protection {
  encrypted: boolean;
  /** True when the owner password was used. */
  ownerUnlocked: boolean;
  /** The PDF permission bits, as a 32-bit number. */
  permissions: number;
}

/** Bits 3-6 and 9-12: print, change, copy, comment, fill, access, assemble, print well. */
const ALL_PERMISSIONS = 0b1111_0011_1100;
const PRINT = 0b100;

const allows = (protection: Protection, bits: number): boolean =>
  !protection.encrypted || protection.ownerUnlocked || (protection.permissions & bits) === bits;

/**
 * A tool writes a new file without the protection of the old one. So a file that its owner
 * restricted needs the owner password first. Reading needs no more than an open file.
 */
export function guardOf(protection: Protection): Guard {
  if (!protection.encrypted) return 'none';
  return allows(protection, ALL_PERMISSIONS) ? 'password' : 'restricted';
}

export const canPrint = (protection: Protection): boolean => allows(protection, PRINT);
