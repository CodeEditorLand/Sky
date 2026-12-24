/**
 * # Sky/Source/Shell/Node.ts: thin router over the node-served workbench shell facts.
 *
 * @module Sky/Shell/Node
 *
 * ## Contract
 *
 * - `NodeShell` (from `Node/Value/NodeShell.ts`): declares the base slot
 *   (`WORKBENCH_WEB_BASE_URL`), entry script, placement path, required
 *   template slots, stylesheet and template file.
 * - `MUST` place the rendered page at `NodeShell.Placement`
 *   (`out/vs/code/browser/workbench/workbench.html`), the file
 *   `webClientServer.js` renders.
 * - `NodeShell.Slots` lists every slot `renderWorkbenchTemplate` substitutes;
 *   a page missing one renders a literal `{{NAME}}`.
 * - `NodeShell` is `as const`; the `NodeShell` type (from
 *   `Node/Type/NodeShell.ts`) is `typeof NodeShell`.
 *
 * ## Limits
 *
 * - Does not render the page or verify the slots at runtime; the template consumer checks them.
 * - Does not define server behaviour; Rest's `webClientServer.js` owns it.
 */

import NodeShellValue from "./Node/Value/NodeShell.js";

import type NodeShellType from "./Node/Type/NodeShell.js";

export { NodeShellValue as NodeShell };

export type NodeShell = NodeShellType;
