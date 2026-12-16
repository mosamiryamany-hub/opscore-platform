'use strict';
// Dependency-free YAML subset parser for GitHub Actions workflow files.
// Replaces the previous parser that shelled out to `ruby -ryaml`, which is not
// guaranteed to exist on CI runners or developer machines (root cause of the
// team5_workflow_permissions_matrix failures: spawn ENOENT).
//
// Supported: block mappings, block sequences (including "- key: value" items),
// block scalars (|, >, |-, >-, |+, >+), flow sequences ([a, b]), single/double
// quoted scalars, plain scalars, comments, blank lines.

function stripComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '#' && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}

function resolveScalar(raw, blocks) {
  const value = raw.trim();
  if (value === '') return null;
  const marker = value.match(/^__BLOCK_(\d+)__$/);
  if (marker) return blocks[Number(marker[1])];
  if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
    return value.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/''/g, "'");
  }
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim();
    if (inner === '') return [];
    return inner.split(',').map((part) => resolveScalar(part, blocks));
  }
  if (value.startsWith('{') && value.endsWith('}')) {
    const inner = value.slice(1, -1).trim();
    if (inner === '') return {};
    const out = {};
    for (const pair of inner.split(',')) {
      const idx = pair.indexOf(':');
      if (idx === -1) { out[pair.trim()] = null; continue; }
      out[pair.slice(0, idx).trim()] = resolveScalar(pair.slice(idx + 1), blocks);
    }
    return out;
  }
  if (value === 'null' || value === '~') return null;
  return value;
}

function prepare(text) {
  const raw = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  const lines = [];
  for (let i = 0; i < raw.length; i += 1) {
    const original = raw[i];
    if (/^\s*$/.test(original)) { lines.push({ blank: true, indent: -1, text: '' }); continue; }
    const indent = original.match(/^ */)[0].length;
    const body = stripComment(original.slice(indent)).replace(/\s+$/, '');
    if (body === '') { lines.push({ blank: true, indent: -1, text: '' }); continue; }

    const blockStart = body.match(/^(.*?):\s*([|>])([+-]?)\s*$/);
    if (blockStart) {
      const style = blockStart[2];
      const chomp = blockStart[3];
      const buffer = [];
      let contentIndent = -1;
      let j = i + 1;
      for (; j < raw.length; j += 1) {
        const line = raw[j];
        if (/^\s*$/.test(line)) { buffer.push(''); continue; }
        const ind = line.match(/^ */)[0].length;
        if (ind <= indent) break;
        if (contentIndent === -1) contentIndent = ind;
        buffer.push(line.slice(contentIndent));
      }
      while (buffer.length && buffer[buffer.length - 1] === '') buffer.pop();
      let value;
      if (style === '|') {
        value = buffer.join('\n');
      } else {
        value = '';
        for (const line of buffer) {
          if (line === '') { value += '\n'; continue; }
          if (value === '' || value.endsWith('\n')) value += line;
          else value += ' ' + line;
        }
      }
      if (chomp !== '-') value += '\n';
      blocks.push(value);
      lines.push({ blank: false, indent, text: blockStart[1] + ': __BLOCK_' + (blocks.length - 1) + '__' });
      i = j - 1;
      continue;
    }
    lines.push({ blank: false, indent, text: body });
  }
  return { lines, blocks };
}

function parseMap(lines, startIdx, indent, blocks) {
  const map = {};
  let idx = startIdx;
  while (idx < lines.length) {
    while (idx < lines.length && lines[idx].blank) idx += 1;
    if (idx >= lines.length) break;
    const line = lines[idx];
    if (line.indent < indent) break;
    if (line.indent > indent) {
      throw new Error('invalid indentation at line "' + line.text + '": deeper block with no owning key');
    }
    if (line.text === '-' || /^-\s/.test(line.text)) break;

    const colon = line.text.indexOf(':');
    let key;
    let rest;
    if (colon === -1) { key = line.text.trim(); rest = ''; } else {
      key = line.text.slice(0, colon).trim();
      rest = line.text.slice(colon + 1).trim();
    }
    if (key.length >= 2 && (key.startsWith('"') || key.startsWith("'"))) key = key.slice(1, -1);
    idx += 1;

    if (rest === '') {
      let look = idx;
      while (look < lines.length && lines[look].blank) look += 1;
      if (look < lines.length && lines[look].indent > indent) {
        const child = parseBlock(lines, look, lines[look].indent, blocks);
        map[key] = child.value;
        idx = child.next;
      } else if (look < lines.length && lines[look].indent === indent
        && (lines[look].text === '-' || /^-\s/.test(lines[look].text))) {
        const seq = parseSequence(lines, look, indent, blocks);
        map[key] = seq.value;
        idx = seq.next;
      } else {
        map[key] = null;
      }
    } else {
      map[key] = resolveScalar(rest, blocks);
    }
  }
  return { value: map, next: idx };
}

function parseSequence(lines, startIdx, indent, blocks) {
  const list = [];
  let idx = startIdx;
  while (idx < lines.length) {
    while (idx < lines.length && lines[idx].blank) idx += 1;
    if (idx >= lines.length) break;
    const line = lines[idx];
    if (line.indent < indent) break;
    if (line.indent > indent) {
      throw new Error('invalid indentation at line "' + line.text + '": deeper block inside sequence');
    }
    if (!(line.text === '-' || /^-\s/.test(line.text))) break;

    const after = line.text.replace(/^-\s?/, '');
    if (after === '') {
      idx += 1;
      let look = idx;
      while (look < lines.length && lines[look].blank) look += 1;
      if (look < lines.length && lines[look].indent > indent) {
        const child = parseBlock(lines, look, lines[look].indent, blocks);
        list.push(child.value);
        idx = child.next;
      } else {
        list.push(null);
      }
      continue;
    }

    const colon = after.indexOf(':');
    const looksLikeKey = colon > -1 && !/^["'{[]/.test(after) && !/^[^:]*:\/\//.test(after);
    if (looksLikeKey) {
      const itemIndent = indent + (line.text.length - after.length);
      lines[idx] = { blank: false, indent: itemIndent, text: after };
      const child = parseMap(lines, idx, itemIndent, blocks);
      list.push(child.value);
      idx = child.next;
    } else {
      list.push(resolveScalar(after, blocks));
      idx += 1;
    }
  }
  return { value: list, next: idx };
}

function parseBlock(lines, startIdx, indent, blocks) {
  let idx = startIdx;
  while (idx < lines.length && lines[idx].blank) idx += 1;
  if (idx >= lines.length) return { value: null, next: idx };
  if (lines[idx].indent !== indent) return { value: null, next: idx };
  if (lines[idx].text === '-' || /^-\s/.test(lines[idx].text)) {
    return parseSequence(lines, idx, indent, blocks);
  }
  return parseMap(lines, idx, indent, blocks);
}

function parseYamlText(text) {
  const { lines, blocks } = prepare(text);
  const result = parseBlock(lines, 0, 0, blocks);
  return result.value || {};
}

function parseWorkflow(textOrFileContent, label) {
  try {
    const doc = parseYamlText(String(textOrFileContent));
    return { workflow: doc.permissions === undefined ? null : doc.permissions, jobs: doc.jobs || {} };
  } catch (error) {
    throw new Error('YAML parse failed for ' + (label || '<inline>') + ': ' + error.message);
  }
}

module.exports = { parseYamlText, parseWorkflow };
