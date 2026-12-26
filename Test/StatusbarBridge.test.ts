/**
 * # Sky/Test/StatusbarBridge.test.ts: status-bar icon markers survive the Sky bridge.
 *
 * @module Test/StatusbarBridge
 *
 * ## Contract
 *
 * - `sky://statusbar/update` keeps `$(icon)` and `$(icon~spin)` markers in the
 *   entry `text` handed to `IStatusbarService`, because the workbench renders
 *   that text through `renderLabelWithIcons`.
 * - `ariaLabel` falls back to the text with markers stripped, and an explicit
 *   `accessibilityInformation.label` still wins.
 * - `MUST` fail when the bridge strips or rewrites an icon marker.
 *
 * ## Limits
 *
 * - The fake statusbar service records entries; the workbench renderer is not
 *   executed.
 */

import { describe, expect, it, vi } from "vitest";

import InstallStatusbar from "../Source/Function/Sky/Bridge/InstallStatusbar.js";

import { CreateFakeBridge } from "./FakeBridge.js";

/** Install the bridge over a recording statusbar service. */
const Install = async () => {

	const { Emit, Register } = CreateFakeBridge();

	const Entries: any[] = [];

	const Statusbar = {
		addEntry: vi.fn(
			(Entry: any, ID: string, Alignment: number, Priority?: number) => {
				const Record = { Alignment, Entry, ID, Priority };

				Entries.push(Record);

				return {
					dispose: vi.fn(),

					update: vi.fn((Next: any) => {
						Record.Entry = Next;
					}),
				};
			},
		),
	};

	await InstallStatusbar({
		GetServices: () => ({ Statusbar }) as any,

		Register,
	});

	return { Emit, Entries, Statusbar };
};

describe("statusbar bridge icons", () => {
	it("preserves $(icon) markers in the entry text", async () => {
		const { Emit, Entries, Statusbar } = await Install();

		await Emit("sky://statusbar/update", {
			alignment: "right",

			id: "ext.status",

			name: "ext",

			priority: 7,

			text: "$(sync~spin) Syncing $(check) 3",
		});

		expect(Statusbar.addEntry).toHaveBeenCalledTimes(1);

		expect(Entries[0].Entry.text).toBe("$(sync~spin) Syncing $(check) 3");

		expect(Entries[0].Entry.ariaLabel).toBe("Syncing 3");

		expect(Entries[0].Alignment).toBe(1);

		expect(Entries[0].Priority).toBe(7);

		await Emit("sky://statusbar/update", {
			id: "ext.status",

			name: "ext",

			text: "$(beaker) Tests",
		});

		expect(Entries[0].Entry.text).toBe("$(beaker) Tests");

		expect(Entries[0].Entry.ariaLabel).toBe("Tests");
	});

	it("prefers an explicit accessibility label", async () => {
		const { Emit, Entries } = await Install();

		await Emit("sky://statusbar/update", {
			accessibilityInformation: { label: "2 problems" },

			id: "ext.status",

			name: "ext",

			text: "$(error) 2 errors",
		});

		expect(Entries[0].Entry.text).toBe("$(error) 2 errors");

		expect(Entries[0].Entry.ariaLabel).toBe("2 problems");
	});
});
