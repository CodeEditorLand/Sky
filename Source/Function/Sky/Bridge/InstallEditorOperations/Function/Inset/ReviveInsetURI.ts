/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/ReviveInsetURI.ts: revives one serialized URI component through the exposed URI service.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/ReviveInsetURI
 */

import { ReviveURIOrValue } from "../../../URI.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

/** Revives one serialized URI component through the exposed URI service. */
export default (Runtime: EditorOperationsRuntime, Value: any): any =>
	ReviveURIOrValue(Value, Runtime.Dependencies.GetServices());
