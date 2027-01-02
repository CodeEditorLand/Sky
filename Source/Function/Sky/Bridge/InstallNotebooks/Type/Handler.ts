/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Type/Handler.ts: handler signature for one notebook lifecycle bridge channel payload
 *
 * @module Bridge/InstallNotebooks/Type/Handler
 */

/** Handler invoked for one bridge channel payload. */
type Handler = (Payload: any) => void;

export type { Handler as default };

