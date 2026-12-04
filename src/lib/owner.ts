/** The project owner's account becomes admin on sign-in. */
export const OWNER_EMAIL = "anujkumar75yadav@gmail.com";

export function isOwnerEmail(email: string | null | undefined): boolean {
  return !!email && email.trim().toLowerCase() === OWNER_EMAIL;
}
