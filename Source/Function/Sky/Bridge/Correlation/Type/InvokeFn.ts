/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Type/InvokeFn.ts: Tauri invoke signature as the bridge modules declare it.
 *
 * @module Bridge/Correlation/Type/InvokeFn
 */

/**
 * Tauri invoke signature as the bridge modules declare it - no type parameter,
 * so a call site that only forwards `Invoke` type-checks against it.
 */
type InvokeFn = (
	Command: string,

	Args?: Record<string, unknown>,
) => Promise<unknown>;

export type { InvokeFn as default };
