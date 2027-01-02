/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/TerminalCompletionServiceLike.ts: minimal `ITerminalCompletionService` shape exposed by `CELExposeAccessor`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/TerminalCompletionServiceLike
 */

/** Minimal `ITerminalCompletionService` shape exposed by `CELExposeAccessor`. */
export default interface TerminalCompletionServiceLike {
	registerTerminalCompletionProvider: (
		ExtensionIdentifier: string,

		ID: string,

		Provider: unknown,
		...TriggerCharacters: string[]
	) => { dispose?: () => void };
}
