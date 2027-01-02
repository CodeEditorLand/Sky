/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Value/NotebooksBridgeState.ts: module-level mutable notebook bridge state singleton shared by the decomposed leaves
 *
 * @module Bridge/InstallNotebooks/Value/NotebooksBridgeState
 */

import CreateNotebooksBridgeState from "../Function/CreateNotebooksBridgeState.js";

/** Module-level mutable notebook bridge state shared by the install pass and listeners. */
export default CreateNotebooksBridgeState();

