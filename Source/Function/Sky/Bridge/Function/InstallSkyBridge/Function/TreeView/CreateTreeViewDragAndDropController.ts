/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/TreeView/CreateTreeViewDragAndDropController.ts: builds the controller relaying workbench drag/drop to Cocoon's `ExtHostTreeViews`.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/TreeView/CreateTreeViewDragAndDropController
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import type CelTreeViewDragAndDropController from "../../Type/CelTreeViewDragAndDropController.js";
import type CelTreeViewOptions from "../../Type/CelTreeViewOptions.js";
import Invoke from "../../Value/Invoke.js";
import SkyBridgeState from "../../Value/SkyBridgeState.js";
import FromDataTransferDTO from "./FromDataTransferDTO.js";
import ToDataTransferDTO from "./ToDataTransferDTO.js";

/** Build the controller that relays workbench drag/drop to Cocoon's `ExtHostTreeViews`. */
const CreateTreeViewDragAndDropController = (
	ViewID: string,

	Options: CelTreeViewOptions,
): CelTreeViewDragAndDropController => {
	return {
		dragMimeTypes: Array.isArray(Options.dragMimeTypes)
			? Options.dragMimeTypes.map(String)
			: [],

		dropMimeTypes: Array.isArray(Options.dropMimeTypes)
			? Options.dropMimeTypes.map(String)
			: [],

		async handleDrag(Handles, OperationUuid) {
			try {
				const DTO = await Invoke("MountainIPCInvoke", {
					method: Channel.CocoonRequest,

					params: [
						"tree.handleDrag",

						{
							operationUuid: OperationUuid,

							sourceTreeItemHandles: Handles,

							sourceViewId: ViewID,
						},
					],
				});

				return DTO ? FromDataTransferDTO(DTO) : undefined;
			} catch {
				return undefined;
			}
		},

		handleDragEnd(OperationUuid) {
			void Invoke("MountainIPCInvoke", {
				method: Channel.CocoonNotify,

				params: [
					"tree.releaseDragOperation",
					{ operationUuid: OperationUuid },
				],
			}).catch(() => {});
		},

		async handleDrop(
			Transfer,

			Target,

			_Token,

			OperationUuid,

			SourceTreeID,

			SourceTreeItemHandles,
		) {
			let RequestID = 0;

			try {
				SkyBridgeState.TreeViewDropRequestID += 1;

				RequestID = SkyBridgeState.TreeViewDropRequestID;

				const DTO = await ToDataTransferDTO(
					Transfer,

					RequestID,

					ViewID,
				);

				await Invoke("MountainIPCInvoke", {
					method: Channel.CocoonRequest,

					params: [
						"tree.handleDrop",

						{
							destinationViewId: ViewID,

							operationUuid: OperationUuid,

							requestId: RequestID,

							sourceTreeItemHandles: SourceTreeItemHandles,

							sourceViewId: SourceTreeID,

							targetHandle: Target?.handle,

							treeDataTransfer: DTO,
						},
					],
				});
			} catch {
				/* drop failures must not escape into the workbench DnD loop */
			} finally {
				if (RequestID > 0)
					SkyBridgeState.TreeViewDropFiles.delete(RequestID);
			}
		},
	};
};

export default CreateTreeViewDragAndDropController;
