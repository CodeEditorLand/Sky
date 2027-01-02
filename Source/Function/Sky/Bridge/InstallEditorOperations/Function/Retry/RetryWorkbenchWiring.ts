/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Retry/RetryWorkbenchWiring.ts: re-runs every idempotent workbench attach section when the accessor publishes its services.
 *
 * @module Bridge/InstallEditorOperations/Function/Retry/RetryWorkbenchWiring
 */

import { OnServicesReady } from "../../../ServiceReadiness.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import AttachCodeEditorEvents from "../ActiveEditor/AttachCodeEditorEvents.js";
import AttachDiffEvents from "../Diff/AttachDiffEvents.js";
import AttachInsetCloseEvents from "../Inset/AttachInsetCloseEvents.js";
import AttachModelContent from "../ModelContent/AttachModelContent.js";
import AttachSaveEvents from "../Save/AttachSaveEvents.js";
import AttachTabEvents from "../Tabs/AttachTabEvents.js";
import AttachVisibleEditorsEvents from "../VisibleEditors/AttachVisibleEditorsEvents.js";

export default (Runtime: EditorOperationsRuntime): void => {
	// ---- Late workbench-service wiring retry ----
	// Workbench services can appear after install: the accessor publishes its
	// bag on `cel:services-ready`. Re-run every idempotent attach section so
	// save, active-editor, model-content, diff, visible-editor, tab/group and
	// inset-close listeners attach when the services arrive late. Each section
	// guards itself, so services present at install are never double-subscribed.
	OnServicesReady(
		() => {
			AttachCodeEditorEvents(Runtime);

			AttachModelContent(Runtime);

			AttachSaveEvents(Runtime);

			AttachDiffEvents(Runtime);

			AttachVisibleEditorsEvents(Runtime);

			AttachTabEvents(Runtime);

			AttachInsetCloseEvents(Runtime);
		},

		{ Once: false },
	);
};
