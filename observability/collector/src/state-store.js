'use strict';

// Atomic on-disk persistence for the collector: the aggregate must survive a collector
// restart, otherwise the multi-instance totals reset and the SLO history is lost.

const fs = require('node:fs');
const path = require('node:path');

class StateStore {
  constructor(options) {
    const opts = options || {};
    this.dir = opts.dir || path.join(process.cwd(), 'var', 'metrics-collector');
    this.file = path.join(this.dir, 'state.json');
  }

  load() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      return JSON.parse(raw);
    } catch (error) {
      return null;
    }
  }

  save(state) {
    fs.mkdirSync(this.dir, { recursive: true });
    const temp = this.file + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(temp, this.file);
    return this.file;
  }
}

module.exports = { StateStore: StateStore };