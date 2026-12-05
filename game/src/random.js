// STARFALL SURVEY — seeded randomness and the sector's name table.
// One job: deterministic numbers and original place names, nothing else.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HEAD = ['Kal', 'Wren', 'Sor', 'Thae', 'Mor', 'Lun', 'Ash', 'Vel', 'Cor', 'Nyx', 'Bel', 'Dra', 'Fen', 'Ith', 'Ostr', 'Zel'];
const TAIL = ['dara', 'wyn', 'eth', 'ia', 'or', 'elle', 'an', 'is', 'ara', 'une', 'oth', 'iel'];
const EPITHET = ['Ember', 'Quiet', 'Far', 'Hollow', 'Bright', 'Low', 'Cold', 'Red', 'Grey', 'Still'];

/** An original two-part place name, e.g. "Kaldara Ember" or "Wrenwyn Quiet". */
export function siteName(rng) {
  const head = HEAD[Math.floor(rng() * HEAD.length)];
  const tail = TAIL[Math.floor(rng() * TAIL.length)];
  const epithet = EPITHET[Math.floor(rng() * EPITHET.length)];
  return `${head}${tail} ${epithet}`;
}

/** Pick one entry from a list with the seeded rng. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** Integer in [min, max] from the seeded rng. */
export function intBetween(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
