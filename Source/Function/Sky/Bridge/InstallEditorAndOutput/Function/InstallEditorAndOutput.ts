	/**
	 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/InstallEditorAndOutput.ts: installs the editor, workspace, window and output channel handlers.
	 *
	 * @module Bridge/InstallEditorAndOutput/Function/InstallEditorAndOutput
	 */

	import type InstallEditorAndOutputDependencies from "../Type/InstallEditorAndOutputDependencies.js";

	import CreateEditorAndOutputRuntime from "./CreateEditorAndOutputRuntime.js";

	import RegisterEditorHandlers from "./Register/RegisterEditorHandlers.js";

	import RegisterOutputHandlers from "./Register/RegisterOutputHandlers.js";

	/** Installs the editor, workspace, window and output channel handlers. */
	export default async (
		Dependencies: InstallEditorAndOutputDependencies,
	): Promise<void> => {
	/**
	 * Stock renderer `MainThreadTextEditors` / `MainThreadNotebooks` already
	 * receives the raw ext-host editor-open frames when native RPC is active.
	 * Ext-host round trips arrive wrapped as `{ RequestIdentifier, Payload }`;
	 * the bare `sky://editor/openDocument` ext-host emitters carry an explicit
	 * `preserveFocus` field, while Wind/deep-link emitters send either a
	 * wrapped request or only `{ uri, viewColumn }`. Yield the actual open to
	 * stock for those ext-host shapes and settle the duplicate round trip with
	 * a neutral stub. The decision is the generated
	 * `SkyEditorAndOutputAdapter.NativeExtensionHostOwns()` policy consequence.
	 */

	/**
	 * Stock renderer `MainThreadBulkEdits` already applies the raw
	 * `$tryApplyWorkspaceEdit` / `$tryApplyWorkspaceEditSequence` frames under
	 * native RPC. Every producer of `sky://workspace/applyEdit` is the
	 * ext-host Relay/Mountain round trip, so Sky acknowledges that duplicate
	 * request without applying the edit a second time. The decision is the
	 * generated `SkyEditorAndOutputAdapter.NativeExtensionHostOwns()` policy
	 * consequence.
	 */

	/**
	 * Stock renderer `MainThreadTextEditors` already applies the raw
	 * `$tryApplyEdits` mutations under native RPC. `sky://editor/applyEdits`
	 * is its fire-and-forget sibling and would otherwise apply the same
	 * entries to the same models through `ApplyEntriesToModels`. The decision is
	 * the generated `SkyEditorAndOutputAdapter.NativeExtensionHostOwns()`
	 * policy consequence.
	 */

	const Runtime = CreateEditorAndOutputRuntime(Dependencies);

	await RegisterEditorHandlers(Runtime);

	await RegisterOutputHandlers(Runtime);
};
