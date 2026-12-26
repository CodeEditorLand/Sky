/**
 * # Sky/Test/FakeBridge/Function/InstallFakeTauri.ts: installs `window.__TAURI_INTERNALS__.invoke` as a recording fake.
 *
 * @module Test/FakeBridge/Function/InstallFakeTauri
 */

import { vi } from "vitest";

import type FakeTauriCall from "../Type/FakeTauriCall.js";

/** Install `window.__TAURI_INTERNALS__.invoke` as a recording fake. */
export default (
	Responder?: (Command: string, Args: any) => unknown,
): {

	Calls: FakeTauriCall[];

	Invoke: ReturnType<typeof vi.fn>;
} => {

	const Calls: FakeTauriCall[] = [];

	const Invoke = vi.fn(async (Command: string, Args?: any) => {
		Calls.push({ Args, Command });

		return Responder ? await Responder(Command, Args) : undefined;
	});

	(globalThis as any).window.__TAURI_INTERNALS__ = { invoke: Invoke };

	return { Calls, Invoke };
};
