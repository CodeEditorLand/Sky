/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/TerminalLinkProviderServiceLike.ts: minimal `ITerminalLinkProviderService` shape exposed by `CELExposeAccessor`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/TerminalLinkProviderServiceLike
 */

/** Minimal `ITerminalLinkProviderService` shape exposed by `CELExposeAccessor`. */
export default interface TerminalLinkProviderServiceLike {
	registerLinkProvider: (Provider: unknown) => { dispose?: () => void };
}
