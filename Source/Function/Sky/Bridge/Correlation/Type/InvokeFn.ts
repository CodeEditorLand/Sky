/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Type/InvokeFunction.ts: Tauri invoke signature as the bridge modules declare it.
 *
 * @module Bridge/Correlation/Type/InvokeFunction
 */

/**
 * Tauri invoke signature as the bridge modules declare it - no type parameter,
 * so a call site that only forwards `Invoke` type-checks against it.
 */
type InvokeFunction = (
	Command: string,

	Args?: Record<string, unknown>,
) => Promise<unknown>;

export type { InvokeFunction as default };
