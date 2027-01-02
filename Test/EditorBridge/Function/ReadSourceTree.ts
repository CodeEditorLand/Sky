/**
 * # Sky/Test/EditorBridge/Function/ReadSourceTree.ts: reads a Rust module file plus every Rust file under its directory in sorted order through the shared source-tree reader.
 *
 * @module Test/EditorBridge/Function/ReadSourceTree
 */

import { ReadTree as ReadSourceTree_Shared } from "../../../../../Script/Test/lib/source-tree.mjs";

import LandRoot from "../Value/LandRoot.js";

/** Reads `<Relative>.rs` plus every `.rs` file under `<Relative>/` in sorted order. */
export default (Relative: string): string =>
	ReadSourceTree_Shared(LandRoot, Relative);
