/**
 * # Sky/Source/Shell/RouteShell/Derive/EmbedderOf.ts: embedder identifier of a shell variant.
 *
 * @module Shell/RouteShell/Derive/EmbedderOf
 */

import Row from "../Internal/Row.js";

import type Embedder from "../Type/Embedder.js";

import type Variant from "../Type/Variant.js";

import ShellTable from "../Value/ShellTable.js";

/** Embedder identifier of a shell variant (`desktop` for Electron/Tauri shells). */
export default (Variant: Variant): Embedder => {
	const Shell = Row(ShellTable[Variant]).Shape.Shell;

	return Shell === "Electron" || Shell === "Tauri" ? "desktop" : "browser";
};
