/**
 * # Sky/Source/Function/Sky/Bridge/Relay.ts: DOM-relay handler factories shared by Sky bridge installers.
 *
 * @module Bridge/Relay
 *
 * ## Contract
 *
 * - `Relay(DOMEventName, Payload) -> void`: dispatches one `CustomEvent(DOMEventName, { detail: Payload })` on `document`.
 * - `SimpleRelay(DOMEventName) -> Handler`: returns a handler that forwards its payload to `Relay(DOMEventName, Payload)`.
 * - `Handler` is `(Payload: any) => void`; the payload is untyped and passed through unmodified.
 *
 * ## Limits
 *
 * - Does not validate `DOMEventName`: an empty string or unknown event name is dispatched verbatim.
 * - Does not check for listeners, clone the payload, or surface dispatch errors; `dispatchEvent` return value is ignored.
 *
 * Because: `InstallSimpleRelays`, `InstallDebug`, `InstallTasksAndDecorations` and `InstallDeadChannelListeners` all register the same `SimpleRelay` wrapper, so one definition keeps the `CustomEvent` dispatch shape in one place.
 */

/** Callback receiving the payload carried by a relayed `CustomEvent`. */
export type Handler = (Payload: any) => void;

/** Dispatch `DOMEventName` on `document` with `Payload` as `CustomEvent.detail`. */
export const Relay = (DOMEventName: string, Payload: any): void => {

	document.dispatchEvent(new CustomEvent(DOMEventName, { detail: Payload }));
};

/** Build a `Handler` that relays each payload through `Relay(DOMEventName, Payload)`. */
export const SimpleRelay = (DOMEventName: string): Handler => {

	return (Payload: any): void => {
		Relay(DOMEventName, Payload);
	};
};
