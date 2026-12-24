/**
 * # Sky/Source/Function/Sky/Bridge/Relay.ts: thin router over the DOM-relay handler factories.
 *
 * @module Bridge/Relay
 *
 * ## Contract
 *
 * - `Relay(DOMEventName, Payload) -> void` (from
 *   `Relay/Function/Relay.ts`): dispatches one `CustomEvent(DOMEventName, {
 *   detail: Payload })` on `document`.
 * - `SimpleRelay(DOMEventName) -> Handler` (from
 *   `Relay/Function/SimpleRelay.ts`): returns a handler that forwards its
 *   payload to `Relay(DOMEventName, Payload)`.
 * - `Handler` (from `Relay/Type/Handler.ts`) is `(Payload: any) => void`; the
 *   payload is untyped and passed through unmodified.
 *
 * ## Limits
 *
 * - Does not validate `DOMEventName`: an empty string or unknown event name is dispatched verbatim.
 * - Does not check for listeners, clone the payload, or surface dispatch errors; `dispatchEvent` return value is ignored.
 *
 * Because: `InstallSimpleRelays`, `InstallDebug`, `InstallTasksAndDecorations` and `InstallDeadChannelListeners` all register the same `SimpleRelay` wrapper, so one definition keeps the `CustomEvent` dispatch shape in one place.
 */

export type { default as Handler } from "./Relay/Type/Handler.js";

export { default as Relay } from "./Relay/Function/Relay.js";

export { default as SimpleRelay } from "./Relay/Function/SimpleRelay.js";
