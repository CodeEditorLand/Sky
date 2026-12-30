/**
 * # Sky/Test/StatusbarBridge.test.ts: the status-bar bridge owns messages only.
 *
 * @module Test/StatusbarBridge
 *
 * ## Contract
 *
 * - `sky://statusbar/update`, `set-entry`, `dispose`, `dispose-entry` and the
 *   returned `SetOrUpdateEntry` helper are explicit no-ops: stock renderer
 *   `MainThreadStatusBar` owns extension entries, so the bridge never calls
 *   `IStatusbarService.addEntry` for them.
 * - `sky://statusbar/set-message` renders Mountain's `{ id, text }` and Vine's
 *   `{ text, hideAfter }` messages under `status.extensionMessage.<id>` with
 *   LEFT alignment and `Number.MIN_VALUE` priority; `$(icon)` markers stay in
 *   the message text.
 * - An update reuses the message accessor, `dispose-message`/empty text/
 *   `visible: false` disposes it, and a numeric `hideAfter` arms the timer.
 * - `MUST` fail when an entry payload reaches `addEntry` or a message loses
 *   its text.
 *
 * ## Limits
 *
 * - The fake statusbar service records entries; the workbench renderer and
 *   `InstallSkyBridge.Register`'s `cel:statusbar:*` DOM relay are not executed.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallStatusbar from "../Source/Function/Sky/Bridge/InstallStatusbar.js";

import { CreateFakeBridge } from "./FakeBridge.js";

/** Install the bridge over a recording statusbar service. */
const Install = async () => {

	const { Emit, Order, Register } = CreateFakeBridge();

	const Entries: any[] = [];

	const Statusbar = {
		addEntry: vi.fn(
			(Entry: any, ID: string, Alignment: number, Priority?: number) => {
				const Record: any = {
					Alignment,
					Entry,
					ID,
					Priority,
					disposed: false,
				};

				Entries.push(Record);

				return {
					dispose: vi.fn(() => {
						Record.disposed = true;
					}),

					update: vi.fn((Next: any) => {
						Record.Entry = Next;
					}),
				};
			},
		),
	};

	const Result = await InstallStatusbar({
		GetServices: () => ({ Statusbar }) as any,

		Register,
	});

	return { Emit, Entries, Order, Result, Statusbar };
};

afterEach(() => {
	vi.useRealTimers();
});

describe("statusbar bridge ownership", () => {
	it("leaves extension entries to stock MainThreadStatusBar", async () => {
		const { Emit, Result, Statusbar } = await Install();

		await Emit("sky://statusbar/update", {
			alignment: "right",

			id: "ext.status",

			name: "ext",

			priority: 7,

			text: "$(sync~spin) Syncing $(check) 3",
		});

		await Emit("sky://statusbar/set-entry", {
			id: "ext.status",

			text: "$(beaker) Tests",
		});

		await Emit("sky://statusbar/dispose", { id: "ext.status" });

		await Emit("sky://statusbar/dispose-entry", { id: "ext.status" });

		Result.SetOrUpdateEntry({ id: "ext.created", text: "Created" });

		expect(Statusbar.addEntry).not.toHaveBeenCalled();

		expect(Result.SetOrUpdateEntry({ id: "ext.created" })).toBeUndefined();
	});

	it("keeps every entry channel registered for the DOM diagnostic relay", async () => {
		const { Order } = await Install();

		for (const Channel of [
			"sky://statusbar/update",

			"sky://statusbar/set-entry",

			"sky://statusbar/dispose",

			"sky://statusbar/dispose-entry",

			"sky://statusbar/set-message",

			"sky://statusbar/dispose-message",
		]) {
			expect(Order, Channel).toContain(Channel);
		}
	});

	it("renders and updates a transient message under its own id", async () => {
		const { Emit, Entries, Statusbar } = await Install();

		await Emit("sky://statusbar/set-message", {
			id: "ext.status",

			text: "$(sync~spin) Syncing $(check) 3",
		});

		expect(Statusbar.addEntry).toHaveBeenCalledTimes(1);

		expect(Entries[0].ID).toBe("status.extensionMessage.ext.status");

		expect(Entries[0].Alignment).toBe(0);

		expect(Entries[0].Priority).toBe(Number.MIN_VALUE);

		expect(Entries[0].Entry.text).toBe("$(sync~spin) Syncing $(check) 3");

		expect(Entries[0].Entry.ariaLabel).toBe(
			"$(sync~spin) Syncing $(check) 3",
		);

		await Emit("sky://statusbar/set-message", {
			id: "ext.status",

			text: "$(beaker) Tests",
		});

		expect(Statusbar.addEntry).toHaveBeenCalledTimes(1);

		expect(Entries[0].Entry.text).toBe("$(beaker) Tests");

		await Emit("sky://statusbar/dispose-message", { id: "ext.status" });

		expect(Entries[0].disposed).toBe(true);
	});

	it("uses the default message id and disposes on empty text", async () => {
		const { Emit, Entries } = await Install();

		await Emit("sky://statusbar/set-message", { text: "Saved" });

		expect(Entries[0].ID).toBe(
			"status.extensionMessage.status.extensionMessage",
		);

		await Emit("sky://statusbar/set-message", { text: "" });

		expect(Entries[0].disposed).toBe(true);
	});

	it("auto-hides a message after hideAfter", async () => {
		vi.useFakeTimers();

		const { Emit, Entries } = await Install();

		await Emit("sky://statusbar/set-message", {
			hideAfter: 100,

			id: "toast",

			text: "Saved",
		});

		expect(Entries[0].disposed).toBe(false);

		vi.advanceTimersByTime(100);

		expect(Entries[0].disposed).toBe(true);
	});
});
