/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/InstallInsetRepaint.ts: repaints parked inset records when the workbench services become ready.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/InstallInsetRepaint
 */

import { OnServicesReady } from "../../../ServiceReadiness.js";
import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";
import PaintInset from "./PaintInset.js";

export default (Runtime: EditorOperationsRuntime): void => {
	// A service that was absent when the inset arrived (or an editor that was
	// not yet created) gets one repaint pass when the accessor publishes its
	// services.
	OnServicesReady(
		() => {
			for (const Record of Runtime.InsetRecords.values())
				PaintInset(Runtime, Record);
		},

		{ Once: false },
	);
};
