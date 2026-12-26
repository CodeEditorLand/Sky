/**
 * # Sky/Test/FakeBridge/Function/Flush.ts: drains pending microtasks so fire-and-forget bridge calls settle.
 *
 * @module Test/FakeBridge/Function/Flush
 */

/** Drain pending microtasks so fire-and-forget bridge calls settle. */
export default async (Turns = 4): Promise<void> => {

	for (let Index = 0; Index < Turns; Index += 1) {
		await Promise.resolve();
	}
};
