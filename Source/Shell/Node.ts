// The node-served product's shell, declared as facts.
//
// These are the things a node-served page must agree with the server about. They
// are declared once, here, and read by the page that renders the template - so
// the entry path, the stylesheet, the base slot and the slot set are configurable
// and inspectable rather than spelled out inside HTML where only a reader can
// find them.
//
// The same declaration is what Rest's placement needs: it must place this page as
// `out/vs/code/browser/workbench/workbench.html`, the file `webClientServer.js:423`
// renders. One description, two consumers.
export const NodeShell = {
	// The route the server serves the tree from. `webClientServer.js` fills
	// `{{WORKBENCH_WEB_BASE_URL}}` with it; the page must not know the value.
	BaseSlot: "WORKBENCH_WEB_BASE_URL",

	// What the page loads, relative to that base.
	Entry: "out/vs/code/browser/workbench/workbench.js",

	// Where the `Sky/NodeShell` Placement row places the rendered page
	// (`Store::Placement::Defaults`) - Maintain's `Place` reducer applies it.
	Placement: "out/vs/code/browser/workbench/workbench.html",

	// Every slot `renderWorkbenchTemplate` substitutes. A page missing one of
	// these renders a literal `{{NAME}}` and the workbench never mounts, so the
	// set is declared and checked rather than trusted.
	Slots: [
		"WORKBENCH_WEB_BASE_URL",

		"WORKBENCH_WEB_CONFIGURATION",

		"WORKBENCH_NLS_URL",

		"WORKBENCH_NLS_FALLBACK_URL",

		"WORKBENCH_AUTH_SESSION",

		"WORKBENCH_SCRIPT_NONCE",
	],

	Style: "out/vs/code/browser/workbench/workbench.css",

	// The file the server reads. Named here so a placement and its consumer
	// cannot drift apart.
	TemplateFile: "vs/code/browser/workbench/workbench.html",
} as const;

export type NodeShell = typeof NodeShell;
