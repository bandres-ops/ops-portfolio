const toMs = (value) => value instanceof Date ? value.getTime() : new Date(value).getTime();
const normalizeInterval = ([start, end]) => { const startMs = toMs(start); const endMs = toMs(end); return Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs ? [startMs, endMs] : null; };
const mergeIntervals = (intervals = []) => intervals.map(normalizeInterval).filter(Boolean).sort((a, b) => a[0] - b[0]).reduce((merged, current) => { const previous = merged[merged.length - 1]; if (!previous || current[0] > previous[1]) merged.push([...current]); else previous[1] = Math.max(previous[1], current[1]); return merged; }, []);
const intersectIntervals = (intervals = [], window) => { const bounded = normalizeInterval(window); if (!bounded) return []; return mergeIntervals(intervals).map(([start, end]) => [Math.max(start, bounded[0]), Math.min(end, bounded[1])]).filter(([start, end]) => end > start); };
const durationSeconds = (intervals = []) => mergeIntervals(intervals).reduce((sum, [start, end]) => sum + (end - start) / 1000, 0);
const boundedRatio = (numerator, denominator) => Number.isFinite(numerator) && Number.isFinite(denominator) && denominator > 0 ? Math.min(1, Math.max(0, numerator / denominator)) : null;
const classifyCheckpoint = ({ actualAt, plannedAt, toleranceSeconds = 300 }) => { if (!actualAt) return 'NOT_REACHED'; if (!plannedAt) return 'NO_SCHEDULE'; const delay = (toMs(actualAt) - toMs(plannedAt)) / 1000; if (delay < -Math.abs(toleranceSeconds)) return 'EARLY'; if (delay > Math.abs(toleranceSeconds)) return 'LATE'; return 'ON_TIME'; };
const checkpointDelaySeconds = ({ actualAt, plannedAt }) => actualAt && plannedAt ? (toMs(actualAt) - toMs(plannedAt)) / 1000 : null;
const routeProgress = ({ completedRequired = 0, totalRequired = 0 }) => boundedRatio(completedRequired, totalRequired);
const resolutionSeconds = ({ createdAt, resolvedAt }) => createdAt && resolvedAt && toMs(resolvedAt) >= toMs(createdAt) ? (toMs(resolvedAt) - toMs(createdAt)) / 1000 : null;
const average = (values = []) => { const valid = values.filter(Number.isFinite); return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null; };
const median = (values = []) => { const valid = values.filter(Number.isFinite).sort((a, b) => a - b); if (!valid.length) return null; const middle = Math.floor(valid.length / 2); return valid.length % 2 ? valid[middle] : (valid[middle - 1] + valid[middle]) / 2; };
const percentile = (values = [], p = 0.5) => { const valid = values.filter(Number.isFinite).sort((a, b) => a - b); if (!valid.length) return null; const index = Math.min(valid.length - 1, Math.max(0, (valid.length - 1) * p)); const lower = Math.floor(index); const upper = Math.ceil(index); return valid[lower] + (valid[upper] - valid[lower]) * (index - lower); };
const reconstructStateIntervals = ({ transitions = [], state = 'OFFLINE', start, end, openState = state }) => {
  const window = normalizeInterval([start, end]);
  if (!window) return [];
  const ordered = transitions
    .map((transition) => ({ at: toMs(transition.at), state: String(transition.state || '').toUpperCase() }))
    .filter((transition) => Number.isFinite(transition.at) && transition.at < window[1] && transition.at >= 0)
    .sort((a, b) => a.at - b.at || a.state.localeCompare(b.state));
  let current = openState;
  let cursor = window[0];
  const intervals = [];
  for (const transition of ordered) {
    if (transition.at < window[0]) { current = transition.state; continue; }
    if (transition.at > cursor && current === state) intervals.push([cursor, transition.at]);
    cursor = Math.max(cursor, transition.at);
    current = transition.state;
  }
  if (cursor < window[1] && current === state) intervals.push([cursor, window[1]]);
  return mergeIntervals(intervals);
};
const sweepConcurrentIntervals = (intervals = []) => {
  const boundaries = intervals.flatMap(([start, end]) => [[toMs(start), 1], [toMs(end), -1]])
    .filter(([at]) => Number.isFinite(at)).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let concurrent = 0; let previous = null; let weighted = 0; let peak = 0;
  for (const [at, delta] of boundaries) {
    if (previous !== null && at > previous) weighted += concurrent * (at - previous) / 1000;
    concurrent += delta; peak = Math.max(peak, concurrent); previous = at;
  }
  const total = boundaries.length > 1 ? (boundaries[boundaries.length - 1][0] - boundaries[0][0]) / 1000 : 0;
  return { peak, weightedSeconds: weighted, coveredSeconds: total, average: total > 0 ? weighted / total : null };
};
module.exports = { mergeIntervals, intersectIntervals, durationSeconds, boundedRatio, classifyCheckpoint, checkpointDelaySeconds, routeProgress, resolutionSeconds, average, median, percentile, reconstructStateIntervals, sweepConcurrentIntervals };
