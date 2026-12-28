/**
 * # Sky/Test/FakeBridge/Function/InstallFakeDOM.ts: installs fake `document`/`window` event targets on `globalThis`.
 *
 * @module Test/FakeBridge/Function/InstallFakeDOM
 */

import type FakeDispatchedEvent from "../Type/FakeDispatchedEvent.js";

import type FakeEventTarget from "../Type/FakeEventTarget.js";

import CreateEventTarget from "./CreateEventTarget.js";

/** Install fake `document`/`window` event targets on `globalThis`. */
export default (): {

	Dispatched: FakeDispatchedEvent[];

	Document: FakeEventTarget;

	Window: FakeEventTarget;
} => {

	if (typeof (globalThis as any).CustomEvent !== "function") {
		(globalThis as any).CustomEvent = class CustomEvent {
			type: string;

			detail: unknown;

			constructor(Type: string, Init?: { detail?: unknown }) {
				this.type = Type;

				this.detail = Init?.detail;
			}
		};
	}

	const Dispatched: FakeDispatchedEvent[] = [];

	const Document = CreateEventTarget("document", Dispatched);

	const Window = CreateEventTarget("window", Dispatched);

	(globalThis as any).document = Document;

	(globalThis as any).window = Window;

	return { Dispatched, Document, Window };
};
