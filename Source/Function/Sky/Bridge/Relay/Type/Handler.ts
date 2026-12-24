/**
 * # Sky/Source/Function/Sky/Bridge/Relay/Type/Handler.ts: callback receiving a relayed `CustomEvent` payload.
 *
 * @module Bridge/Relay/Type/Handler
 */

/** Callback receiving the payload carried by a relayed `CustomEvent`. */
type Handler = (Payload: any) => void;

export type { Handler as default };
