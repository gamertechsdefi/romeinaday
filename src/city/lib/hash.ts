/**
 * The address bar's hash as a set of keys: `#landmark=pantheon&hour=18.5`.
 * Each reader and writer touches only its own key.
 */

function entries() {
  return new URLSearchParams(window.location.hash.replace(/^#/, ""));
}

export function readHash(key: string): string | null {
  return entries().get(key);
}

/** Sets or (with null) removes one key, without adding a history entry. */
export function writeHash(key: string, value: string | null) {
  const params = entries();
  if (value === null) params.delete(key);
  else params.set(key, value);
  const hash = params.toString();
  const { pathname, search } = window.location;
  window.history.replaceState(null, "", hash ? `#${hash}` : pathname + search);
}
