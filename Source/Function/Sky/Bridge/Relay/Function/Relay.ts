/**
 * # Sky/Source/Function/Sky/Bridge/Relay/Function/Relay.ts: dispatches one `CustomEvent` on `document`.
 *
 * @module Bridge/Relay/Function/Relay
 */

/** Dispatch `DOMEventName` on `document` with `Payload` as `CustomEvent.detail`. */
export default (DOMEventName: string, Payload: any): void => {

	document.dispatchEvent(new CustomEvent(DOMEventName, { detail: Payload }));
};
