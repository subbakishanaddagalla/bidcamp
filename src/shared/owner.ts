export const OWNER_EMAIL = 'kishanaddagalla@gmail.com';

export function isSiteOwnerEmail(
  email: string | null | undefined,
  emailVerified?: boolean | null
): boolean {
  if (!emailVerified || !email) return false;
  return email.trim().toLowerCase() === OWNER_EMAIL;
}
