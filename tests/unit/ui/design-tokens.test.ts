import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrast, parseHex, readTokens } from '../support/contrast.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const CSS = readFileSync(join(ROOT, 'src', 'ui', 'styles.css'), 'utf8');
const TOKENS = readTokens(CSS);

/** Text on a surface, as the interface pairs them (D-05). */
const TEXT_PAIRS: [text: string, surface: string][] = [
  ['--ink', '--card'],
  ['--ink', '--paper'],
  ['--ink', '--signal'],
  ['--ink', '--signal-strong'],
  ['--ink', '--warn'],
  ['--ink', '--sky'],
  ['--ink-soft', '--card'],
  ['--ink-soft', '--paper'],
  ['--accent', '--card'],
  ['--accent-ink', '--accent'],
  ['--good', '--card'],
  ['--ok', '--card'],
  ['--risky', '--card'],
  ['--card', '--edge'],
  ['--ink', '--risky-soft'],
  ['--risky', '--risky-soft'],
];

/** The focus frame against everything a button can lie on (D-03). */
const FOCUS_SURFACES = ['--card', '--paper', '--signal', '--sky'];

describe('design tokens (D-01, D-05)', () => {
  it('names every colour of the kit', () => {
    for (const name of [
      '--ink',
      '--ink-soft',
      '--paper',
      '--card',
      '--line',
      '--edge',
      '--signal',
      '--signal-strong',
      '--warn',
      '--good',
      '--good-fill',
      '--ok',
      '--risky',
      '--risky-fill',
      '--focus',
      '--sky',
      '--track',
      '--risky-soft',
    ]) {
      expect(TOKENS.get(name), name).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it.each(TEXT_PAIRS)('%s on %s reaches 4.5 to 1 (N-302)', (text, surface) => {
    expect(contrast(TOKENS, text, surface)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(FOCUS_SURFACES)('the focus frame stands out from %s with 3 to 1 (D-03)', (surface) => {
    expect(contrast(TOKENS, '--focus', surface)).toBeGreaterThanOrEqual(3);
  });

  it('gives titles a narrow face and no typewriter face (D-02)', () => {
    const display = TOKENS.get('--display') ?? '';
    expect(display).toMatch(/condensed|narrow/i);
    expect(display).toMatch(/sans-serif\s*$/);
    // Rules of the phases still say --pixel; it follows the titles until they are moved over.
    expect(TOKENS.get('--pixel')).toBe(display);
    expect(display).not.toMatch(/monospace/);
  });

  it('keeps colour values out of the rules below the kit (D-01)', () => {
    const kitEnd = CSS.indexOf('/* end of kit */');
    expect(kitEnd).toBeGreaterThan(0);
    const rules = CSS.slice(kitEnd);
    // Buttons, cards and the panel were moved to the kit in this step; later steps shrink the rest.
    for (const selector of ['.btn', '.btn-primary', '.card', '.panel']) {
      const blocks = [
        ...rules.matchAll(new RegExp(`(?:^|\\n)\\${selector}(?::[a-z-]+)? \\{([^}]*)\\}`, 'g')),
      ];
      expect(blocks.length, selector).toBeGreaterThan(0);
      for (const block of blocks) expect(block[1], selector).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});

describe('legal page (D-10)', () => {
  const LEGAL = readTokens(readFileSync(join(ROOT, 'public', 'rechtliches.css'), 'utf8'));

  it('uses the colours and the title face of the kit, value for value', () => {
    // The page stands alone (S-11) and so carries a copy; this keeps the copy honest.
    expect(LEGAL.size).toBeGreaterThanOrEqual(8);
    for (const [name, value] of LEGAL) expect(value, name).toBe(TOKENS.get(name));
  });

  it('names no colour of its own outside that copy', () => {
    const css = readFileSync(join(ROOT, 'public', 'rechtliches.css'), 'utf8');
    const rules = css.slice(css.indexOf('}', css.indexOf(':root')));
    expect(rules).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe('contrast helper', () => {
  it('measures black on white as 21 and a colour on itself as 1', () => {
    const tokens = new Map([
      ['--a', '#000000'],
      ['--b', '#ffffff'],
    ]);
    expect(contrast(tokens, '--a', '--b')).toBeCloseTo(21, 5);
    expect(contrast(tokens, '--b', '--a')).toBeCloseTo(21, 5);
    expect(contrast(tokens, '--a', '--a')).toBe(1);
  });

  it('finds a weak pair: white on signal yellow fails', () => {
    const tokens = new Map([
      ['--text', '#ffffff'],
      ['--surface', '#ffc61a'],
    ]);
    expect(contrast(tokens, '--text', '--surface')).toBeLessThan(4.5);
  });

  it('follows a token that points at another token', () => {
    const tokens = readTokens(':root {\n  --ink: #16233a;\n  --edge: var(--ink);\n}\n');
    expect(tokens.get('--edge')).toBe('#16233a');
  });

  it('refuses a missing token and a value that is not a hex colour', () => {
    const tokens = new Map([['--a', '#ffffff']]);
    expect(() => contrast(tokens, '--a', '--missing')).toThrow(/--missing/);
    expect(() => parseHex('red')).toThrow(/red/);
  });

  it('reads nothing from a stylesheet without a root block', () => {
    expect(readTokens('.a { color: #fff; }').size).toBe(0);
  });
});
