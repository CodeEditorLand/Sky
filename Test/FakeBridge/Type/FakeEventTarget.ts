/**
 * # Sky/Test/FakeBridge/Type/FakeEventTarget.ts: minimal event-target stand-in with listener bookkeeping.
 *
 * @module Test/FakeBridge/Type/FakeEventTarget
 */

/** Minimal event-target stand-in with listener bookkeeping. */
type FakeEventTarget = {

	addEventListener: (
		Type: string,

		Handler: (Event: any) => void,

		Options?: { once?: boolean } | boolean,
	) => void;

	removeEventListener: (Type: string, Handler: (Event: any) => void) => void;

	dispatchEvent: (Event: any) => boolean;

	/** Test-side helper: dispatch a `CustomEvent` of `Type` with `Detail`. */
	Dispatch: (Type: string, Detail?: unknown) => void;

	Listeners: Map<
		string,

		Array<{ Handler: (Event: any) => void; Once: boolean }>
	>;
};

export type { FakeEventTarget as default };
