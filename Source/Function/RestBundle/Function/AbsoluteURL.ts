/**
 * # Sky/Source/Function/RestBundle/Function/AbsoluteURL.ts: resolves a manifest URL against `base`.
 *
 * @module Function/RestBundle/Function/AbsoluteURL
 */

/** Resolve a manifest URL against `base`; absolute values are kept. */
export default (Value: string, Base: string): string =>
	Value.startsWith("/") ? Value : `${Base}${Value.replace(/^\.\//, "")}`;
