/**
 * @module Function/Polyfill/Claim
 * @description
 * One-shot install guard shared by the Electron polyfills: a polyfill claims
 * a `window` key once, so a second import (HMR, double load, sync fallback)
 * is a no-op. Returns `false` when there is no `window` (SSR) or the key is
 * already claimed.
 */

/** Claim `Key` on `window` for one install. */
export function Claim(Key: string): boolean {
	if (typeof window === "undefined") return false;

	const Registry = window as unknown as Record<string, unknown>;

	if (Registry[Key] === true) return false;

	Registry[Key] = true;

	return true;
}

export default Claim;
