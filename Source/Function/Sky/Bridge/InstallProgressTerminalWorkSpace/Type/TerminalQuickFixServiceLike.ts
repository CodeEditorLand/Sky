/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/TerminalQuickFixServiceLike.ts: minimal `ITerminalQuickFixService` shape exposed by `CELExposeAccessor`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/TerminalQuickFixServiceLike
 */

/** Minimal `ITerminalQuickFixService` shape exposed by `CELExposeAccessor`. */
export default interface TerminalQuickFixServiceLike {
	registerQuickFixProvider: (
		ID: string,

		Provider: unknown,
	) => { dispose?: () => void };
}
