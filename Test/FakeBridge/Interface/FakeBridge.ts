/**
 * # Sky/Test/FakeBridge/Interface/FakeBridge.ts: fake bridge capture returned by `CreateFakeBridge`.
 *
 * @module Test/FakeBridge/Interface/FakeBridge
 */

/** Fake bridge capture returned by `CreateFakeBridge`. */
export default interface FakeBridge {

	Channels: Map<string, (Payload: any) => unknown>;

	Order: string[];

	Register: (
		Channel: string,

		Handler: (Payload: any) => unknown,
	) => Promise<void>;

	Emit: (Channel: string, Payload?: unknown) => Promise<void>;
}
