import { store } from '../store.js';
import { throttle } from '../util.js';

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds - minutes * 60).padStart(2, '0')}`;
}

function classify(entry) {
  if (entry.kind === 'chat') return entry.enemy ? 'chat enemy' : 'chat';
  if (/destroyed|shot down|crashed/.test(entry.msg)) return 'kill';
  if (/has achieved|has disconnected|first strike/.test(entry.msg)) return 'award';
  return '';
}

// The game's feeds carry the previous match too. Its clock restarts, so a big backwards jump marks
// where this match begins.
function currentMatch(log) {
  let start = 0;
  for (let i = 1; i < log.length; i++) {
    if (log[i].time < log[i - 1].time - 60) start = i;
  }
  return log.slice(start);
}

function chatPrefix(entry) {
  if (!entry.sender) return '';
  return `${entry.mode ? `[${entry.mode}] ` : ''}${entry.sender}: `;
}

export class LogPage {
  constructor(root) {
    root.innerHTML = '<div class="scroll"><div class="section"></div><div class="section"></div></div>';
    this.scroll = root.querySelector('.scroll');
    [this.objectives, this.lines] = root.querySelectorAll('.section');
    this.version = -1;
    this.missionText = null;
    this.due = throttle(250);
  }

  render() {
    if (!this.due()) return;
    this.renderMission();
    if (store.logVersion === this.version) return;
    this.version = store.logVersion;

    const pinned = this.scroll.scrollHeight - this.scroll.scrollTop - this.scroll.clientHeight < 40;
    // Player names and chat are free text from other people: textContent only.
    this.lines.replaceChildren(...currentMatch(store.log).map(entry => {
      const line = document.createElement('div');
      line.className = `log-line ${classify(entry)}`;
      if (typeof entry.time === 'number') {
        const time = document.createElement('time');
        time.textContent = formatTime(entry.time);
        line.append(time);
      }
      line.append(chatPrefix(entry) + entry.msg);
      return line;
    }));
    if (pinned) this.scroll.scrollTop = this.scroll.scrollHeight;
  }

  renderMission() {
    const objectives = (store.slow?.mission?.objectives ?? []).filter(o => o.status !== 'undefined');
    const key = JSON.stringify(objectives);
    if (key === this.missionText) return;
    this.missionText = key;
    this.objectives.replaceChildren(...objectives.map(objective => {
      const row = document.createElement('div');
      row.className = `objective ${String(objective.status).replace(/\W/g, '')}`;
      row.textContent = objective.text;
      return row;
    }));
  }
}
