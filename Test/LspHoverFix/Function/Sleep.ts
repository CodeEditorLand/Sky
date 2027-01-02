/**
 * # Sky/Test/LspHoverFix/Function/Sleep.ts: awaits one real-time delay.
 *
 * @module Test/LspHoverFix/Function/Sleep
 */

/** Awaits one real-time delay in milliseconds. */
export default (Milliseconds: number): Promise<void> =>
	new Promise((Resolve) => setTimeout(Resolve, Milliseconds));
