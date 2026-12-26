/**
 * # Sky/Test/FakeBridge/Type/FakeDispatchedEvent.ts: one dispatched DOM event recorded by the fake target.
 *
 * @module Test/FakeBridge/Type/FakeDispatchedEvent
 */

/** One dispatched DOM event recorded by the fake target. */
type FakeDispatchedEvent = {

	Detail: unknown;

	Target: "document" | "window";

	Type: string;
};

export type { FakeDispatchedEvent as default };
