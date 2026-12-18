/**
 * @module Bridge/Relay
 *
 * ## What this is
 *
 * Shared DOM-relay handler factories for Sky bridge installers.
 *
 * ## Why it exists
 *
 * `InstallSimpleRelays`, `InstallDebug` and `InstallTasksAndDecorations` all
 * registered the same `SimpleRelay(DOMEventName)` wrapper; one definition
 * keeps the `CustomEvent` dispatch contract in one place.
 *
 * ## What it refuses
 *
 * - A missing event name: callers pass a literal `cel:*` event; an empty
 *   string is still dispatched verbatim rather than guessed.
 */

export type Handler = (Payload: any) => void;

export const Relay = (DOMEventName: string, Payload: any): void => {
	document.dispatchEvent(
		new CustomEvent(DOMEventName, { detail: Payload }),
	);
};

export const SimpleRelay = (DOMEventName: string): Handler => {
	return (Payload: any): void => {
		Relay(DOMEventName, Payload);
	};
};
