/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Command/TerminalDispatch.ts: builds a handler that relays its payload under the named `cel:*` DOM event.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Command/TerminalDispatch
 */

import { Relay } from "../../../../Relay.js";

/** Build a handler that relays its payload under the named `cel:*` DOM event. */
export default (Type: string) => (Detail: unknown) => {
	Relay(Type, Detail);
};
