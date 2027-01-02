/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/DataChannel/RetryDataChannelServices.ts: retries attaching the data-channel and link-presentation relays when the workbench services become ready.
 *
 * @module Bridge/InstallEditorOperations/Function/DataChannel/RetryDataChannelServices
 */

import { OnServicesReady } from "../../../ServiceReadiness.js";

import type EditorOperationsRuntime from "../../Type/EditorOperationsRuntime.js";

import AttachDataChannelServices from "./AttachDataChannelServices.js";

export default (Runtime: EditorOperationsRuntime): void => {
	OnServicesReady(
		() => {
			AttachDataChannelServices(Runtime);
		},

		{ Once: false },
	);
};
