/**
 * # Sky/Test/FakeBridge/Class/FakeEmitter.ts: minimal workbench `Emitter` replacement.
 *
 * @module Test/FakeBridge/Class/FakeEmitter
 */

import { vi } from "vitest";

/** Minimal workbench `Emitter` replacement. */
export default class FakeEmitter {

	Listeners: Array<(Event: any) => void> = [];

	event = (Listener: (Event: any) => void) => {
		this.Listeners.push(Listener);

		return {
			dispose: () => {
				this.Listeners = this.Listeners.filter(
					(Each) => Each !== Listener,
				);
			},
		};
	};

	fire = (Event?: any): void => {
		for (const Listener of [...this.Listeners]) Listener(Event);
	};

	dispose = vi.fn();
}
