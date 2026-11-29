/** Reads the custom properties of the first `:root` block; a `var(--x)` is replaced by its value. */
export function readTokens(css: string): Map<string, string> {
  const tokens = new Map<string, string>();
  const root = /:root\s*\{([^}]*)\}/.exec(css);
  if (!root?.[1]) return tokens;
  for (const match of root[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const [, name, raw] = match;
    if (!name || !raw) continue;
    const value = raw.trim().replace(/\s+/g, ' ');
    const alias = /^var\((--[a-z0-9-]+)\)$/.exec(value);
    tokens.set(name, alias?.[1] ? (tokens.get(alias[1]) ?? value) : value);
  }
  return tokens;
}

export function parseHex(value: string): [number, number, number] {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  if (!match) throw new Error(`Not a six-digit hex colour: ${value}`);
  return [1, 2, 3].map((i) => Number.parseInt(match[i] ?? '', 16)) as [number, number, number];
}

/** Relative luminance as WCAG 2 defines it. */
function luminance(value: string): number {
  const [r, g, b] = parseHex(value).map((channel) => {
    const share = channel / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio of two named tokens, from 1 to 21. */
export function contrast(tokens: Map<string, string>, first: string, second: string): number {
  const values = [first, second].map((name) => {
    const value = tokens.get(name);
    if (value === undefined) throw new Error(`Unknown token: ${name}`);
    return luminance(value);
  }) as [number, number];
  const [light, dark] = values[0] >= values[1] ? values : [values[1], values[0]];
  return (light + 0.05) / (dark + 0.05);
}
