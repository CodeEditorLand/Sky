/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalResize.ts: relays `sky://terminal/resize` as `cel:terminal:resize`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Channel/HandleTerminalResize
 */

import TerminalDispatch from "../Command/TerminalDispatch.js";

/** Relays `sky://terminal/resize` as `cel:terminal:resize`. */
export default (Raw: unknown): void => {
	const { id, cols, rows } = Raw as {
		id: string;

		cols?: number;

		rows?: number;
	};

	TerminalDispatch("cel:terminal:resize")({ cols, id, rows });
};
