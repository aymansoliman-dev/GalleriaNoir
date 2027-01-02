// Guard for clearly explicit search terms. Unsplash's own "high" content filter
// does the real filtering on every request below.
export const BLOCKED_TERMS = new Set([
  "porn", "pornography", "porno", "xxx", "nsfw", "nude", "nudes", "naked",
  "sex", "sexy", "erotic", "hentai", "masturbation", "orgasm", "blowjob",
  "dick", "cock", "pussy", "tits", "boobs", "whore", "slut", "rape", "pedo",
  "pedophile", "incest", "fuck", "fucking", "shit", "bitch", "cunt", "milf",
  "onlyfans",
]);

export function isAppropriateQuery(searchQuery) {
  if (typeof searchQuery !== "string") return false;
  const words = searchQuery.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return words.length > 0 && !words.some((word) => BLOCKED_TERMS.has(word));
}
