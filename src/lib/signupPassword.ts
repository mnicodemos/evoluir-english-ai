/** Matches the existing signup requirement; sign-in is never revalidated here. */
export function validSignupPassword(password: string): boolean {
  return password.length >= 6 && /[a-zA-Z]/.test(password) && /[0-9]/.test(password);
}
