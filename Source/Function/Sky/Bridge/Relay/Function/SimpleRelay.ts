/**
 * # Sky/Source/Function/Sky/Bridge/Relay/Function/SimpleRelay.ts: builds a handler that forwards its payload through `Relay`.
 *
 * @module Bridge/Relay/Function/SimpleRelay
 */

import type Handler from "../Type/Handler.js";

import Relay from "./Relay.js";

/** Build a `Handler` that relays each payload through `Relay(DOMEventName, Payload)`. */
export default (DOMEventName: string): Handler => {

	return (Payload: any): void => {
		Relay(DOMEventName, Payload);
	};
};
