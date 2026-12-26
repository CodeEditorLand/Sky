/**
 * # Sky/Test/FakeBridge/Function/CreateFakeBridge.ts: builds a fake bridge capturing handlers per channel.
 *
 * @module Test/FakeBridge/Function/CreateFakeBridge
 */

import type FakeBridge from "../Interface/FakeBridge.js";

/** Build a fake bridge whose `Register` captures handlers per channel. */
export default (): FakeBridge => {

	const Channels = new Map<string, (Payload: any) => unknown>();

	const Order: string[] = [];

	const Register = async (
		Channel: string,

		Handler: (Payload: any) => unknown,
	): Promise<void> => {
		Order.push(Channel);

		Channels.set(Channel, Handler);
	};

	const Emit = async (Channel: string, Payload?: unknown): Promise<void> => {
		const Handler = Channels.get(Channel);

		if (!Handler) throw new Error(`No handler registered for ${Channel}`);

		await Handler(Payload);
	};

	return { Channels, Emit, Order, Register };
};
