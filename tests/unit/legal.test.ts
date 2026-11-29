import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..', '..');
const PAGE = readFileSync(join(ROOT, 'public', 'rechtliches.html'), 'utf8');

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

function findEmails(text: string): string[] {
  return text.match(EMAIL) ?? [];
}

/** Everything the build ships: the entry page, the static files and all bundled sources and contents. */
function shippedFiles(): string[] {
  const files = [join(ROOT, 'index.html')];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else files.push(path);
    }
  };
  for (const dir of ['public', 'src', 'content']) walk(join(ROOT, dir));
  return files;
}

describe('legal page (S-11)', () => {
  it('has every section the requirement lists', () => {
    for (const id of ['kontakt', 'datenschutz', 'haftung', 'fiktion', 'ai', 'lizenz']) {
      expect(PAGE, id).toContain(`id="${id}"`);
    }
    expect(PAGE).toContain('GitHub Pages');
    expect(PAGE).toContain('localStorage');
    expect(PAGE).toContain('Kundenportal Talberg');
  });

  it('needs no script, no inline style and no resource from a third party', () => {
    expect(PAGE).not.toMatch(/<script/i);
    expect(PAGE).not.toMatch(/<style|\sstyle=/i);
    expect(PAGE).not.toMatch(/\son[a-z]+=/i);
    expect(PAGE).not.toMatch(/<(?:img|iframe|video|audio|object|embed)\b/i);
    const loaded = [...PAGE.matchAll(/<link[^>]*href="([^"]+)"/g)].map((match) => match[1]);
    expect(loaded).toEqual(['rechtliches.css']);
    expect(PAGE).toContain("default-src 'none'");
  });

  it('links only to the project on GitHub and to GitHub’s privacy statement, always over https', () => {
    const external = [...PAGE.matchAll(/<a\s[^>]*href="([^"]+)"/g)]
      .map((match) => match[1] as string)
      .filter((href) => href !== './');
    expect(external.length).toBeGreaterThan(0);
    for (const href of external) {
      expect(href).toMatch(/^https:\/\/(github\.com\/fynnsm\/riskgame\/|docs\.github\.com\/)/);
    }
  });

  it('is written in Swiss spelling', () => {
    expect(PAGE).not.toContain('ß');
  });
});

describe('no personal data in what the site ships (S-12)', () => {
  it('recognises an e-mail address, so the scan below cannot pass by accident', () => {
    expect(findEmails('Schreib an vorname.name@example.org oder ruf an.')).toEqual([
      'vorname.name@example.org',
    ]);
    expect(findEmails('three@0.187.0 und @media (min-width: 600px)')).toEqual([]);
  });

  it('finds no e-mail address and no mailto link in the shipped files', () => {
    const hits: string[] = [];
    for (const file of shippedFiles()) {
      const text = readFileSync(file, 'utf8');
      for (const email of findEmails(text)) hits.push(`${file}: ${email}`);
      if (/mailto:/i.test(text)) hits.push(`${file}: mailto`);
    }
    expect(hits).toEqual([]);
  });
});
