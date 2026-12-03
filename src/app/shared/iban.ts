/** IBAN helpers for "Transferência bancária (fora da app)". The server checks it again. */
export function normaliseIban(raw: string | null | undefined): string {
  return String(raw ?? '').replace(/[\s.-]/g, '').toUpperCase();
}

/** ISO 13616 check digits (mod 97), the same rule the bank uses: catches most typos. */
export function validIban(raw: string | null | undefined): boolean {
  const iban = normaliseIban(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const ch of moved) {
    const value = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch;
    for (const digit of value) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}

/** "PT50 0002 0123 …" */
export function groupIban(raw: string | null | undefined): string {
  return normaliseIban(raw).replace(/(.{4})(?!$)/g, '$1 ');
}
