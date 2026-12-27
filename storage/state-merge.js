// storage/state-merge.js — three-way merge of two versions of the account state. Pure.
// ─────────────────────────────────────────────
// Used when the cloud refuses a write because another device saved first (version
// conflict), and when a whole-account backup is restored. `base` is the state both
// sides started from (null when unknown), `ours` is preferred where both sides changed
// the same thing. Day records, coverlines and cycle summaries merge one key at a time;
// map settings and the profile merge one field at a time. A change always beats a
// deletion, so nobody's edit disappears; without a base nothing is deleted at all.

const MAP_COLLECTIONS = ["entries", "coverlines", "cycleSummaries"];

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "undefined";
}

/** True when both values hold the same data, whatever the order of their keys. */
export const sameData = (left, right) => stableJson(left) === stableJson(right);

const isRecord = value => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** One value: the side that changed it wins; where both changed it, `ours`; a change beats a deletion. */
function mergeValue(base, ours, theirs) {
  if (sameData(ours, theirs)) return ours;
  if (sameData(ours, base)) return theirs;
  if (sameData(theirs, base)) return ours;
  return ours === undefined ? theirs : ours;
}

function mergeKeys(base, ours, theirs, mergeOne = mergeValue) {
  const merged = {};
  const keys = new Set([...Object.keys(ours ?? {}), ...Object.keys(theirs ?? {})]);
  keys.forEach(key => {
    const value = mergeOne(base?.[key], ours?.[key], theirs?.[key]);
    if (value !== undefined) merged[key] = value;
  });
  return merged;
}

function mergeMap(base, ours, theirs) {
  if (ours === undefined || theirs === undefined) {
    // Created on one side, or deleted on one side: deleted only if the other side left it as it was.
    const kept = ours ?? theirs;
    if (base === undefined) return kept;
    return sameData(kept, base) ? undefined : kept;
  }
  const fields = mergeKeys(base, ours, theirs);
  MAP_COLLECTIONS.forEach(name => {
    if (ours[name] === undefined && theirs[name] === undefined) return;
    if (!isRecord(ours[name] ?? {}) || !isRecord(theirs[name] ?? {})) return;
    fields[name] = mergeKeys(base?.[name], ours[name], theirs[name]);
  });
  return fields;
}

/** Merges two account states ({ profile, maps, activeMapId }) that grew apart from `base`. */
export function mergeAccountStates(base, ours, theirs) {
  const maps = mergeKeys(base?.maps, ours.maps, theirs.maps, mergeMap);
  const profile = mergeKeys(base?.profile, ours.profile, theirs.profile);
  const wanted = mergeValue(base?.activeMapId, ours.activeMapId, theirs.activeMapId);
  const activeMapId = wanted == null ? null
    : [wanted, ours.activeMapId, theirs.activeMapId].find(id => id && Object.hasOwn(maps, id)) ?? Object.keys(maps)[0] ?? null;
  return { profile, maps, activeMapId };
}
