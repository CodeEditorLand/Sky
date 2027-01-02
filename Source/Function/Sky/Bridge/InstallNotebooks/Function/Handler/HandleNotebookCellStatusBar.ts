/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Handler/HandleNotebookCellStatusBar.ts: handles `sky://notebook/cell-status-bar` by relaying the payload as the `cel:notebook:cell-status-bar` DOM event
 *
 * @module Bridge/InstallNotebooks/Function/Handler/HandleNotebookCellStatusBar
 */

import { Relay } from "../../../Relay.js";

/** Handles `sky://notebook/cell-status-bar`: relay the payload as a DOM event. */
const HandleNotebookCellStatusBar = (Payload: any): void => {
	Relay("cel:notebook:cell-status-bar", Payload);
};

export default HandleNotebookCellStatusBar;

