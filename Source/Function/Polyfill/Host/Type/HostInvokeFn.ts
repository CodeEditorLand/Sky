/**
 * # Sky/Source/Function/Polyfill/Host/Type/HostInvokeFunction.ts: a command-shaped host invoke.
 *
 * @module Function/Polyfill/Host/Type/HostInvokeFunction
 */

/** A command-shaped host invoke. */
type HostInvokeFunction = <T = unknown>(
	Command: string,

	Args?: Record<string, unknown>,
) => Promise<T>;

export type { HostInvokeFunction as default };
