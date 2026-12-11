/** BCrypt (the server) only takes up to 72 bytes: accents take 2, emojis 4. Same rule as the app. */
export const PASSWORD_MAX_BYTES = 72;
export function utf8Bytes(text: string): number {
  return new TextEncoder().encode(text ?? '').length;
}
export function passwordTooLong(text: string): boolean {
  return utf8Bytes(text) > PASSWORD_MAX_BYTES;
}
export const PASSWORD_TOO_LONG = 'A palavra-passe pode ter no máximo 72 caracteres (menos se tiver acentos ou emojis). Escolhe uma mais curta.';
