/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/NonceOf.ts: returns the nonce Mountain injected for terminal `ID`, when known.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/NonceOf
 */

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";

/** Returns the nonce Mountain injected for terminal `ID`, when known. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: number,
): string => Runtime.ShellIntegrationNonces.get(ID) ?? "";
