/**
 * # Sky/Source/Shell/Node.ts: facts the node-served workbench shell agrees with the server on
 *
 * @module Sky/Shell/Node
 *
 * ## Contract
 *
 * - `NodeShell`: declares the base slot (`WORKBENCH_WEB_BASE_URL`), entry script, placement path, required template slots, stylesheet and template file.
 * - `MUST` place the rendered page at `NodeShell.Placement` (`out/vs/code/browser/workbench/workbench.html`), the file `webClientServer.js` renders.
 * - `NodeShell.Slots` lists every slot `renderWorkbenchTemplate` substitutes; a page missing one renders a literal `{{NAME}}`.
 * - `NodeShell` is `as const`; the `NodeShell` type is `typeof NodeShell`.
 *
 * ## Limits
 *
 * - Does not render the page or verify the slots at runtime; the template consumer checks them.
 * - Does not define server behaviour; Rest's `webClientServer.js` owns it.
 */
export const NodeShell = {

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

/** Static type of the `NodeShell` declaration. */
export type NodeShell = typeof NodeShell;
