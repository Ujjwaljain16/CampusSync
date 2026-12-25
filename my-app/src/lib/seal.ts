function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function generator(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STEPS = 540;

/**
 * SVG path data for the line pattern of a credential. It is a visual fingerprint for
 * recognising a credential, not a security check: only the signature proves anything.
 */
export function sealPaths(seed: string): string[] {
  const next = generator(hash(seed));
  const pick = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const rings = [
    { base: 74, swing: 9 + next() * 9, lobes: pick(9, 17), copies: 5 },
    { base: 45, swing: 11 + next() * 9, lobes: pick(5, 11), copies: 5 },
    { base: 18, swing: 5 + next() * 8, lobes: pick(3, 7), copies: 4 },
  ];
  return rings.flatMap(({ base, swing, lobes, copies }) => {
    const inner = lobes + pick(2, 6);
    const depth = 0.25 + next() * 0.3;
    return Array.from({ length: copies }, (_, copy) => {
      const shift = (copy / copies) * Math.PI * 2;
      let d = '';
      for (let s = 0; s <= STEPS; s++) {
        const t = (s / STEPS) * Math.PI * 2;
        const r = base + swing * (Math.sin(lobes * t + shift) * (1 - depth) + Math.sin(inner * t - shift) * depth);
        d += `${s === 0 ? 'M' : 'L'}${(r * Math.cos(t)).toFixed(1)} ${(r * Math.sin(t)).toFixed(1)}`;
      }
      return `${d}Z`;
    });
  });
}
