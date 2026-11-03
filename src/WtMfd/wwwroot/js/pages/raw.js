import { store } from '../store.js';
import { esc, isNum, throttle } from '../util.js';

// Every field the game is sending right now. Also the way to capture data from a new vehicle type.
export class RawPage {
  constructor(root) {
    root.innerHTML = `<div class="scroll">
      <div class="raw-tools">
        <input type="search" placeholder="Filter fields">
        <button>SAVE SNAPSHOT</button>
      </div>
      <table class="data"></table></div>`;
    this.filter = root.querySelector('input');
    this.table = root.querySelector('table');
    this.due = throttle(250);
    root.querySelector('button').onclick = saveSnapshot;
  }

  render() {
    if (!this.due()) return;
    const needle = this.filter.value.trim().toLowerCase();
    const rows = [
      ...Object.entries(store.fast?.state ?? {}).map(([key, value]) => ['state', key, value]),
      ...Object.entries(store.fast?.indicators ?? {}).map(([key, value]) => ['ind', key, value]),
    ]
      .filter(([, key]) => key.toLowerCase().includes(needle))
      .map(([source, key, value]) =>
        `<tr><td>${esc(key)}</td><td>${esc(isNum(value) ? +value.toFixed(3) : value)}</td><td>${source}</td></tr>`);
    this.table.innerHTML = rows.join('');
  }
}

function saveSnapshot() {
  const snapshot = { takenAt: new Date().toISOString(), fast: store.fast, slow: store.slow };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }));
  link.download = `wtmfd-snapshot-${snapshot.takenAt.replace(/[:.]/g, '-')}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}
