/**
 * # Sky/Source/Function/RestBundle/Function/AbsoluteUrl.ts: resolves a manifest URL against `base`.
 *
 * @module Function/RestBundle/Function/AbsoluteUrl
 */

/** Resolve a manifest URL against `base`; absolute values are kept. */
export default (Value: string, Base: string): string =>
	Value.startsWith("/") ? Value : `${Base}${Value.replace(/^\.\//, "")}`;
