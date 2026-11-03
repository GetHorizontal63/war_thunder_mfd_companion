// Latest telemetry from the server. Pages read from here each frame.
export const store = {
  connected: false,
  fast: null,      // { connected, state, indicators }
  slow: null,      // { connected, mapInfo, objects, mission }
  log: [],
  logVersion: 0,
};

const LOG_LIMIT = 300;

export function connect(onChange) {
  const source = new EventSource('/api/stream');

  source.addEventListener('fast', e => {
    store.fast = JSON.parse(e.data);
    store.connected = store.fast.connected;
    onChange();
  });
  source.addEventListener('slow', e => {
    store.slow = JSON.parse(e.data);
    onChange();
  });
  source.addEventListener('log-reset', e => {
    store.log = JSON.parse(e.data);
    store.logVersion++;
  });
  source.addEventListener('log', e => {
    const received = performance.now();
    const entries = JSON.parse(e.data).map(entry => ({ ...entry, received }));
    store.log = store.log.concat(entries).slice(-LOG_LIMIT);
    store.logVersion++;
  });
  source.onerror = () => {
    store.connected = false;
    store.fast = null;
    store.slow = null;
    onChange();
  };
}

export const indicators = () => (store.fast?.indicators?.valid ? store.fast.indicators : null);
export const flightState = () => (store.fast?.state?.valid ? store.fast.state : null);
export const army = () => indicators()?.army ?? null;
export const mapInfo = () => (store.slow?.mapInfo?.valid ? store.slow.mapInfo : null);
export const mapObjects = () => store.slow?.objects ?? [];
export const player = () => mapObjects().find(o => o.icon === 'Player') ?? null;

export function vehicleName(type = indicators()?.type) {
  if (!type) return '';
  return String(type).split('/').pop().replace(/_/g, ' ').toUpperCase();
}
