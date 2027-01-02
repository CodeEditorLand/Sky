/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Type/TerminalProfileServiceLike.ts: minimal `ITerminalProfileService` shape exposed by `CELExposeAccessor`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Type/TerminalProfileServiceLike
 */

/** Minimal `ITerminalProfileService` shape exposed by `CELExposeAccessor`. */
export default interface TerminalProfileServiceLike {
	registerTerminalProfileProvider: (
		ExtensionIdentifier: string,

		ID: string,

		Provider: unknown,
	) => { dispose?: () => void };

	registerInternalContributedProfile?: (Profile: {
		extensionIdentifier: string;

		id: string;

		title: string;
	}) => { dispose?: () => void };

	overrideDefaultProfile?: (
		ExtensionIdentifier: string,

		ID: string,
	) => { dispose?: () => void };
}
