// Characters that can hide a word from a pattern: soft hyphen (0xAD), zero-width space, joiners
// and direction marks (0x200B-0x200F), line and paragraph separators (0x2028, 0x2029), word
// joiner (0x2060) and byte-order mark (0xFEFF). Built from codes so the file holds no invisible text.
const INVISIBLE_CODES = [0xad, 0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x2028, 0x2029, 0x2060, 0xfeff];
const INVISIBLE = new RegExp('[' + INVISIBLE_CODES.map((c) => String.fromCharCode(c)).join('') + ']', 'g');

// Plain text for matching: compatibility-normalised, without invisible characters, spaces collapsed.
export function normaliseText(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(INVISIBLE, '')
    .replace(/\s+/g, ' ')
    .trim();
}
