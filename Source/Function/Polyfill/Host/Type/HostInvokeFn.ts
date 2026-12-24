/**
 * # Sky/Source/Function/Polyfill/Host/Type/HostInvokeFn.ts: a command-shaped host invoke.
 *
 * @module Function/Polyfill/Host/Type/HostInvokeFn
 */

/** A command-shaped host invoke. */
type HostInvokeFn = <T = unknown>(
	Command: string,

	Args?: Record<string, unknown>,
) => Promise<T>;

export type { HostInvokeFn as default };
