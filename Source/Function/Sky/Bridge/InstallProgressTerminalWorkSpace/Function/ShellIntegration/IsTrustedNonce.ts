/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/IsTrustedNonce.ts: whether `Nonce` matches the shell-integration nonce for terminal `ID`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/ShellIntegration/IsTrustedNonce
 */

import type ProgressTerminalWorkSpaceRuntime from "../../Type/ProgressTerminalWorkSpaceRuntime.js";
import NonceOf from "./NonceOf.js";

/** Whether `Nonce` matches the shell-integration nonce for terminal `ID`. */
export default (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	ID: number,
	Nonce: string | undefined,
): boolean => {
	const Expected = NonceOf(Runtime, ID);

	return (
		Expected.length > 0 && typeof Nonce === "string" && Nonce === Expected
	);
};
