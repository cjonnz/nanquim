const BLOCKED_TERMS = ['spam', 'scam', 'phishing'];

export function containsProfanity(text: string): boolean {
  const lower = text.toLowerCase();
  return BLOCKED_TERMS.some((term) => lower.includes(term));
}
