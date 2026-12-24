/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Type/InvokeLike.ts: Tauri invoke signature with the generic preserved.
 *
 * @module Bridge/Correlation/Type/InvokeLike
 */

/**
 * Tauri invoke signature, generic preserved so `invoke<void>(...)` at the call
 * sites keeps type-checking after the wrapper is applied.
 */
type InvokeLike = <T = unknown>(
	Command: string,

	Args?: Record<string, unknown>,

	Options?: unknown,
) => Promise<T>;

export type { InvokeLike as default };
