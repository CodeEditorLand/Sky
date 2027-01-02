/**
 * # Sky/Test/EditorBridge/Function/ReadSource.ts: reads one file from the Land root as UTF-8 text through the shared source-tree reader.
 *
 * @module Test/EditorBridge/Function/ReadSource
 */

import { Read as ReadSource_Shared } from "../../../../../Script/Test/lib/source-tree.mjs";

import LandRoot from "../Value/LandRoot.js";

/** Reads `<Relative>` from the Land root as UTF-8 text. */
export default (Relative: string): string => ReadSource_Shared(LandRoot, Relative);
