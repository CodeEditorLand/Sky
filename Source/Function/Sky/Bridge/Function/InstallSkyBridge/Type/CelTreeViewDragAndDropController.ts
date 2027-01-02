/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Type/CelTreeViewDragAndDropController.ts: subset of `ITreeViewDragAndDropController` the bridge implements.
 *
 * @module Bridge/Function/InstallSkyBridge/Type/CelTreeViewDragAndDropController
 */

/** The subset of `ITreeViewDragAndDropController` the bridge implements. */
export default interface CelTreeViewDragAndDropController {
	/** Mime types the extension accepts on drop. */
	readonly dropMimeTypes: string[];

	/** Mime types the extension provides on drag. */
	readonly dragMimeTypes: string[];

	/** Ask Cocoon's ext host for the drag payload. */
	handleDrag(
		sourceTreeItemHandles: string[],

		operationUuid: string,

		token: unknown,
	): Promise<unknown>;

	/** Tell Cocoon the drag operation ended. */
	handleDragEnd?(operationUuid: string): void;

	/** Forward the drop payload to Cocoon's ext host. */
	handleDrop(
		dataTransfer: unknown,

		target: { handle?: string } | undefined,

		token: unknown,

		operationUuid?: string,

		sourceTreeId?: string,

		sourceTreeItemHandles?: string[],
	): Promise<void>;
}
