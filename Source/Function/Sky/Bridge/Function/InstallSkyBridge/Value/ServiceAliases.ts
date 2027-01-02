/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Value/ServiceAliases.ts: canonical service aliases filled into the exposed bag when only the short key is exposed.
 *
 * @module Bridge/Function/InstallSkyBridge/Value/ServiceAliases
 */

/** Canonical aliases filled into the exposed bag when the accessor only exposes the short key. */
const ServiceAliases: Readonly<Record<string, string>> = {
	CommandService: "Commands",

	DecorationsService: "Decorations",

	EditorService: "Editor",

	OutputService: "Output",

	ProgressService: "Progress",

	QuickInputService: "QuickInput",

	SCMService: "SCM",

	Tests: "TestService",

	ViewsService: "Views",
};

export default ServiceAliases;
