/**
 * # Sky/Source/Shell/Node/Value/NodeShell.ts: facts the node-served workbench shell agrees with the server on.
 *
 * @module Shell/Node/Value/NodeShell
 */

/** Static facts the node-served workbench shell agrees with the server on. */
const NodeShell = {

	/** The route the server serves the tree from; `webClientServer.js` fills `{{WORKBENCH_WEB_BASE_URL}}` with it. */
	BaseSlot: "WORKBENCH_WEB_BASE_URL",

	/** What the page loads, relative to that base. */
	Entry: "out/vs/code/browser/workbench/workbench.js",

	/** Where the `Sky/NodeShell` Placement row places the rendered page (`Store::Placement::Defaults`). */
	Placement: "out/vs/code/browser/workbench/workbench.html",

	/** Every slot `renderWorkbenchTemplate` substitutes; a missing one renders a literal `{{NAME}}` and the workbench never mounts. */
	Slots: [
		"WORKBENCH_WEB_BASE_URL",

		"WORKBENCH_WEB_CONFIGURATION",

		"WORKBENCH_NLS_URL",

		"WORKBENCH_NLS_FALLBACK_URL",

		"WORKBENCH_AUTH_SESSION",

		"WORKBENCH_SCRIPT_NONCE",
	],

	/** Stylesheet the page loads, relative to the base. */
	Style: "out/vs/code/browser/workbench/workbench.css",

	/** The file the server reads; named here so a placement and its consumer cannot drift apart. */
	TemplateFile: "vs/code/browser/workbench/workbench.html",
} as const;

export default NodeShell;
