/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/WorkSpace/HandleWorkSpacesChanged.ts: relays `sky://workspaces/changed` with `{ added, folders, removed }`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/WorkSpace/HandleWorkSpacesChanged
 */

import { Relay } from "../../../Relay.js";

/** Relays `sky://workspaces/changed` with `{ added, folders, removed }`. */
export default (Raw: unknown): void => {
	const { added, removed, folders } = Raw as {
		added?: unknown;

		removed?: unknown;

		folders?: unknown;
	};

	Relay("cel:workspaces:changed", { added, folders, removed });
};
