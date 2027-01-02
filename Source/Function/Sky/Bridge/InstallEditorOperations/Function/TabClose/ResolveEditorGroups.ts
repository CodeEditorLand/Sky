/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/TabClose/ResolveEditorGroups.ts: reads the live `IEditorGroupsService` from the service bag.
 *
 * @module Bridge/InstallEditorOperations/Function/TabClose/ResolveEditorGroups
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

/** Reads the live `IEditorGroupsService` from the service bag. */
export default (Runtime: EditorOperationsRuntime): any =>
	ReadCelService<any>(
		CelServiceKey.EditorGroups,
		Runtime.Dependencies.GetServices(),
	) ?? null;
