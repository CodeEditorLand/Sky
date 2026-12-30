/**
 * # Sky/Test/FakeBridge/Function/CreateEventTarget.ts: builds a fake event target recording dispatches.
 *
 * @module Test/FakeBridge/Function/CreateEventTarget
 */

import type FakeDispatchedEvent from "../Type/FakeDispatchedEvent.js";

import type FakeEventTarget from "../Type/FakeEventTarget.js";

/** Build a fake event target recording dispatches into `Dispatched`. */
export default (
	Target: "document" | "window",

	Dispatched: FakeDispatchedEvent[],
): FakeEventTarget => {

	const Listeners: FakeEventTarget["Listeners"] = new Map();

	const addEventListener = (
		Type: string,

		Handler: (Event: any) => void,

		Options?: { once?: boolean } | boolean,
	): void => {
		if (typeof Handler !== "function") return;

		const Once =
			typeof Options === "object" && Options !== null
				? Options.once === true
				: false;

		const Entries = Listeners.get(Type) ?? [];

		Entries.push({ Handler, Once });

		Listeners.set(Type, Entries);
	};

	const removeEventListener = (
		Type: string,

		Handler: (Event: any) => void,
	): void => {
		const Entries = Listeners.get(Type);

		if (!Entries) return;

		const Remaining = Entries.filter((Entry) => Entry.Handler !== Handler);

		if (Remaining.length === 0) Listeners.delete(Type);

		else Listeners.set(Type, Remaining);
	};

	const Deliver = (Event: any): void => {
		const Type = String(Event?.type ?? "");

		Dispatched.push({ Detail: Event?.detail, Target, Type });

		const Entries = [...(Listeners.get(Type) ?? [])];

		for (const Entry of Entries) {
			if (Entry.Once) removeEventListener(Type, Entry.Handler);

			try {
				Entry.Handler(Event);
			} catch {
				/* DOM listeners in the bridge swallow their own errors */
			}
		}
	};

	const dispatchEvent = (Event: any): boolean => {
		Deliver(Event);

		return true;
	};

	const Dispatch = (Type: string, Detail?: unknown): void => {
		const Ctor = (globalThis as any).CustomEvent;

		Deliver(
			typeof Ctor === "function"
				? new Ctor(Type, { detail: Detail })
				: { detail: Detail, type: Type },
		);
	};

	return {
		Dispatch,

		Listeners,

		addEventListener,

		dispatchEvent,

		removeEventListener,
	};
};
