/**
 * # Sky/Test/OutputChannels.test.ts: behavior tests for the output-channel mirror.
 *
 * @module Test/OutputChannels
 *
 * ## Contract
 *
 * - `OutputChannels().GetOrCreate(id, name)` creates and returns the in-memory
 *   buffer once, reuses it on later calls, and never reveals the Output panel
 *   (channel creation must not steal focus; only `sky://output/show` does).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Exercises the pure channel mirror only; the live workbench Output service
 *   and panel are not executed.
 */

import { describe, expect, it, vi } from "vitest";

import OutputChannels from "../Source/Function/Sky/Bridge/OutputChannels.js";

describe("output channel mirror", () => {
	it("creates a reusable buffer without showing the Output panel", () => {
		const Execute = vi.fn();

		(globalThis as any).__CEL_WORKBENCH__ = {
			commands: { executeCommand: Execute },
		};

		const { Channels, GetOrCreate } = OutputChannels();

		const Buffer = GetOrCreate("ext-output", "Extension Output");

		expect(Buffer).toEqual([]);

		expect(Channels.get("ext-output")).toBe(Buffer);

		expect(GetOrCreate("ext-output", "Extension Output")).toBe(Buffer);

		expect(Execute).not.toHaveBeenCalled();

		delete (globalThis as any).__CEL_WORKBENCH__;
	});
});
