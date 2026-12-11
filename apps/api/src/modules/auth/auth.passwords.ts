import { hash, verify } from '@node-rs/argon2';

// Argon2id with the OWASP minimum profile (19 MiB memory, 2 iterations, 1 lane).
// Stated explicitly so a library default change can never weaken stored hashes.
const ARGON2_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    // A malformed stored hash must behave like a wrong password, never a 500.
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/**
 * Verifies against a throwaway hash so a login for an unknown email costs about the same as one
 * for a known email. Always returns false.
 */
export async function burnPasswordCheck(password: string): Promise<false> {
  dummyHash ??= hashPassword('shelfspace-timing-equalisation');
  await verifyPassword(await dummyHash, password);
  return false;
}
