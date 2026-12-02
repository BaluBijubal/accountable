/**
 * Guards for the color tokens (spec, Color tokens): every color lives in tokens.css, and every
 * token a file reads is defined there.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = path.resolve(import.meta.dirname, '..');
const TOKENS_FILE = path.join(SRC, 'styles', 'tokens.css');
const tokensCss = readFileSync(TOKENS_FILE, 'utf8');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(css|ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

const isTest = (file: string) => /\.test\.tsx?$/.test(file) || file.includes(`${path.sep}test${path.sep}`);
const appFiles = sourceFiles(SRC).filter((file) => !isTest(file));

/** Each match of `pattern` in the app's files, as "file:line: match". */
function findInApp(pattern: RegExp, files = appFiles): string[] {
  return files.flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, i) => Array.from(line.matchAll(pattern), (m) => `${path.relative(SRC, file)}:${i + 1}: ${m[0]}`)),
  );
}

/** The custom properties a block of CSS sets. */
function definedIn(css: string): Set<string> {
  return new Set(Array.from(css.matchAll(/(--[\w-]+)\s*:/g), (m) => m[1]));
}

const LIGHT_BLOCK = tokensCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? '';
const DARK_BLOCK = tokensCss.match(/:root\[data-theme='dark'\]\s*\{([^}]*)\}/)?.[1] ?? '';

/** The tokens a block of tokens.css sets, by name. */
function tokensIn(block: string): Map<string, string> {
  return new Map(Array.from(block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g), (m) => [m[1], m[2].trim()]));
}

const LIGHT = tokensIn(LIGHT_BLOCK);
// Dark mode keeps every light value it doesn't set itself.
const DARK = new Map([...LIGHT, ...tokensIn(DARK_BLOCK)]);
const MODES = [
  ['light', LIGHT],
  ['dark', DARK],
] as const;

/** A token's value, following var(--other) to the value it names. */
function valueOf(tokens: Map<string, string>, name: string): string {
  const value = tokens.get(name) ?? '';
  const named = value.match(/^var\((--[\w-]+)\)$/)?.[1];
  return named ? valueOf(tokens, named) : value;
}

/** WCAG's contrast ratio between two colors written as #rrggbb. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const TINTS = [...LIGHT.keys()].filter((name) => name.startsWith('--tint-'));
const TEXT_SHADES = ['--green-text', '--marigold-text', '--coral-text', '--info-text', '--alert-text'];

/** The text and background pairs that must reach 4.5:1 in both modes (QA3). */
const PAIRS: [text: string, background: string][] = [
  ...['--ink', '--ink-muted'].flatMap((text) => ['--page', '--panel'].map((bg): [string, string] => [text, bg])),
  ...['--ink', '--ink-muted-strong'].flatMap((text) => [...TINTS, '--track'].map((bg): [string, string] => [text, bg])),
  ...TEXT_SHADES.map((text): [string, string] => [text, '--panel']),
  ['--on-inverse', '--inverse'],
  ['--on-inverse-muted', '--inverse'],
  ['--on-inverse', '--stage-won'],
  ...['--info-strong', '--alert-strong', '--alert-strong-hover'].map((bg): [string, string] => ['--on-strong', bg]),
  ...['--primary', '--primary-hover', '--secondary', '--tertiary'].map((bg): [string, string] => ['--on-bright', bg]),
  ['--mist', '--rail'],
];

describe('the color tokens', () => {
  it('leaves no raw color outside tokens.css', () => {
    // A hex color, also as %23 inside an image's URL, or rgb(), rgba(), hsl() and hsla().
    const raw = findInApp(
      /(?:#|%23)[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/gi,
      appFiles.filter((file) => file !== TOKENS_FILE),
    );
    expect(raw).toEqual([]);
  });

  it('defines every token a file reads', () => {
    const defined = definedIn(tokensCss);
    // Radix sets its own, such as --radix-popover-trigger-width, on the elements it draws.
    const missing = findInApp(/var\(\s*(--[\w-]+)/g).filter((use) => {
      const name = use.slice(use.indexOf('var(') + 4).trim();
      return !defined.has(name) && !name.startsWith('--radix-');
    });
    expect(missing).toEqual([]);
  });

  // The arrow is an image, and an image's URL can't read a token, so it carries its own copy.
  it.each(MODES)("draws the select's arrow in --ink-muted in %s mode", (_mode, tokens) => {
    const stroke = tokens.get('--select-arrow')?.match(/stroke='%23([0-9a-f]{6})'/i)?.[1];
    expect(`#${stroke}`.toLowerCase()).toBe(tokens.get('--ink-muted')?.toLowerCase());
  });

  it('has dark mode set only tokens light mode has, and turn the browser’s own controls dark', () => {
    const unknown = [...tokensIn(DARK_BLOCK).keys()].filter((name) => !LIGHT.has(name));
    expect(unknown).toEqual([]);
    expect(DARK_BLOCK).toMatch(/color-scheme:\s*dark;/);
  });

  it.each(MODES)('keeps text at 4.5:1 or more in %s mode (QA3)', (_mode, tokens) => {
    const low = PAIRS.flatMap(([text, background]) => {
      const [fg, bg] = [valueOf(tokens, text), valueOf(tokens, background)];
      if (![fg, bg].every((color) => /^#[0-9a-f]{6}$/i.test(color))) return [`${text} on ${background}: not #rrggbb`];
      const ratio = contrast(fg, bg);
      return ratio < 4.5 ? [`${text} on ${background}: ${ratio.toFixed(2)}:1`] : [];
    });
    expect(low).toEqual([]);
  });
});
