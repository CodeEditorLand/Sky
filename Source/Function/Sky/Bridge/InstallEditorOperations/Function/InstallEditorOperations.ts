/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/InstallEditorOperations.ts: installs the editor operations handlers and workbench event subscriptions.
 *
 * @module Bridge/InstallEditorOperations/Function/InstallEditorOperations
 */

import type InstallEditorOperationsDependencies from "../Type/InstallEditorOperationsDependencies.js";

import AttachCodeEditorEvents from "./ActiveEditor/AttachCodeEditorEvents.js";
import RegisterEditorApplyTextEdits from "./ApplyTextEdits/RegisterEditorApplyTextEdits.js";
import CreateEditorOperationsRuntime from "./CreateEditorOperationsRuntime.js";
import AttachDataChannelServices from "./DataChannel/AttachDataChannelServices.js";
import RelayDataChannelSend from "./DataChannel/RelayDataChannelSend.js";
import RetryDataChannelServices from "./DataChannel/RetryDataChannelServices.js";
import RegisterDecorationSetRanges from "./Decoration/RegisterDecorationSetRanges.js";
import AttachDiffEvents from "./Diff/AttachDiffEvents.js";
import AttachInsetCloseEvents from "./Inset/AttachInsetCloseEvents.js";
import InstallInsetRepaint from "./Inset/InstallInsetRepaint.js";
import RegisterInsetHandlers from "./Inset/RegisterInsetHandlers.js";
import RelayInsetFromWebview from "./Inset/RelayInsetFromWebview.js";
import AttachModelContent from "./ModelContent/AttachModelContent.js";
import RegisterEditorRevealRange from "./RevealRange/RegisterEditorRevealRange.js";
import RetryWorkbenchWiring from "./Retry/RetryWorkbenchWiring.js";
import AttachSaveEvents from "./Save/AttachSaveEvents.js";
import AttachTabEvents from "./Tabs/AttachTabEvents.js";
import RegisterTabCloseHandlers from "./TabClose/RegisterTabCloseHandlers.js";
import AttachVisibleEditorsEvents from "./VisibleEditors/AttachVisibleEditorsEvents.js";

/** Installs the editor operations handlers and workbench event subscriptions. */
export default async (
	Dependencies: InstallEditorOperationsDependencies,
): Promise<void> => {
	const Runtime = CreateEditorOperationsRuntime(Dependencies);

	await RegisterDecorationSetRanges(Runtime);

	await RegisterEditorApplyTextEdits(Runtime);

	AttachCodeEditorEvents(Runtime);

	AttachModelContent(Runtime);

	AttachSaveEvents(Runtime);

	AttachDiffEvents(Runtime);

	AttachVisibleEditorsEvents(Runtime);

	AttachTabEvents(Runtime);

	await RegisterEditorRevealRange(Runtime);

	await RegisterInsetHandlers(Runtime);

	InstallInsetRepaint(Runtime);

	RelayInsetFromWebview(Runtime);

	AttachInsetCloseEvents(Runtime);

	AttachDataChannelServices(Runtime);

	RetryDataChannelServices(Runtime);

	RelayDataChannelSend(Runtime);

	await RegisterTabCloseHandlers(Runtime);

	RetryWorkbenchWiring(Runtime);
};
