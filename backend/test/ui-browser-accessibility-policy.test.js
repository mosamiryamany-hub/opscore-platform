'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function linearChannel(value) {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const value = hex.replace('#', '');
  const channels = [0, 2, 4].map(offset => parseInt(value.slice(offset, offset + 2), 16));
  return 0.2126 * linearChannel(channels[0]) +
    0.7152 * linearChannel(channels[1]) +
    0.0722 * linearChannel(channels[2]);
}

function contrastRatio(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('command palette uses named navigation links rather than a nameless listbox', () => {
  const source = read('web/fabric-core.js');
  assert.match(source, /<nav class="palette__list" aria-label="Command navigation"><\\/nav>/);
  assert.doesNotMatch(source, /role="listbox"|setAttribute\\('role', 'option'\\)/);
});

test('all control-room buttons include their visible room title in the accessible name', () => {
  const source = read('web/control-rooms.html');
  const expected = {
    dispatch: 'Dispatch',
    assurance: 'Assurance',
    inventory: 'Inventory',
    field: 'Field Operations',
    incident: 'Incident',
    tenant: 'Tenant Boundary',
    billing: 'Billing',
    release: 'Release',
    contact: 'Contact Center',
    twin: 'Digital Twin'
  };
  const cards = [...source.matchAll(/<article\\b([^>]*)>([\\s\\S]*?)<\\/article>/g)]
    .filter(match => /\\bdata-room=/.test(match[1]));
  assert.equal(cards.length, Object.keys(expected).length);

  const seen = new Set();
  for (const match of cards) {
    const attributes = match[1];
    const body = match[2];
    const id = attributes.match(/\\bdata-room="([^"]+)"/)?.[1];
    const accessibleName = attributes.match(/\\baria-label="([^"]+)"/)?.[1];
    const visibleName = body.match(/class="room__name">([^<]+)</)?.[1];
    assert.ok(id && Object.hasOwn(expected, id), 'known room identifier');
    assert.equal(visibleName, expected[id], 'visible room title is unchanged: ' + id);
    assert.ok(accessibleName && accessibleName.includes(visibleName),
      'accessible name contains visible room title: ' + id);
    assert.match(attributes, /\\brole="button"/, 'room retains button semantics: ' + id);
    seen.add(id);
  }
  assert.deepEqual([...seen].sort(), Object.keys(expected).sort());
});

test('Contact Center command shortcut has a matching accessible name', () => {
  const source = read('web/contact-center.html');
  const button = source.match(/<button\\b(?=[^>]*\\bdata-palette\\b)([^>]*)>([\\s\\S]*?)<\\/button>/);
  assert.ok(button, 'command palette button exists');
  assert.equal(button[2].trim(), '⌘K', 'visible shortcut remains unchanged');
  const accessibleName = button[1].match(/\\baria-label="([^"]+)"/)?.[1];
  assert.equal(accessibleName, '⌘K');
  assert.doesNotMatch(button[1], /data-i18n-aria-label/);
});

test('database proof security link meets WCAG AA normal-text contrast on its card background', () => {
  const source = read('web/verify/database.html');
  const style = source.match(/\\.card a\\s*\\{\\s*color:\\s*(#[0-9a-f]{6});\\s*text-decoration:\\s*underline\\s*\\}/i);
  assert.ok(style, 'database proof link has an explicit underlined foreground color');
  const ratio = contrastRatio(style[1], '#0c1220');
  assert.ok(ratio >= 4.5, 'contrast ratio must be at least 4.5:1; got ' + ratio.toFixed(2));
});

test('serious and critical axe findings fail the browser acceptance job', () => {
  const source = read('scripts/ui-browser-audit.js');
  assert.match(source, /const blockingAxeImpacts = new Set\\(\\['critical', 'serious'\\]\\);/);
  assert.match(source, /axe\\.violations\\.filter\\(v => blockingAxeImpacts\\.has\\(v\\.impact\\)\\)/);
  assert.match(source, /kind: 'axe-blocking', impact: violation\\.impact/);
});
