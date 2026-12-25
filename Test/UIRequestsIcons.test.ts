/**
 * # Sky/Test/UIRequestsIcons.test.ts: quick-pick items keep their ThemeIcon and icon-path icons.
 *
 * @module Test/UIRequestsIcons
 *
 * ## Contract
 *
 * - `sky://quickpick/show` maps `iconPath` DTOs through `MapItems`, so a
 *   `ThemeIcon` becomes `iconClass` with a separate `codicon-modifier-*`
 *   class for `~modifiers` (`sync~spin`), and a URI icon becomes the
 *   workbench `{ dark, light }` `iconPath` pair.
 * - Plain string items still map to a label-only item.
 * - `MUST` fail when a one-shot quick pick drops its icons or emits an invalid
 *   codicon class.
 *
 * ## Limits
 *
 * - Uses a recording fake quick pick; the workbench widget is not executed.
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallUIRequests from "../Source/Function/Sky/Bridge/InstallUIRequests.js";

import { CreateFakeBridge, CreateFakeURI, InstallFakeServices } from "./FakeBridge.js";

/** Build a fake workbench quick pick recording assigned items. */
const CreatePicker = () => ({
	items: [] as any[],

	placeholder: "",

	title: "",

	step: undefined as unknown,

	totalSteps: undefined as unknown,

	matchOnDescription: false,

	matchOnDetail: false,

	canSelectMany: false,

	ignoreFocusOut: false,

	selectedItems: [] as any[],

	onDidAccept: vi.fn(),

	onDidHide: vi.fn(),

	show: vi.fn(),

	dispose: vi.fn(),
});

afterEach(() => {
	InstallFakeServices(null);
});

describe("quick-pick icon mapping", () => {
	it("maps ThemeIcon modifiers and URI icon paths on one-shot quick picks", async () => {
		const { Emit, Register } = CreateFakeBridge();

		const Picker = CreatePicker();

		const QuickInput = { createQuickPick: vi.fn(() => Picker) };

		InstallFakeServices({ URI: CreateFakeURI(), QuickInput });

		await InstallUIRequests({
			Register,

			ResolveUIRequest: vi.fn(async () => undefined),

			ShowNotification: vi.fn(),
		});

		await Emit("sky://quickpick/show", {
			RequestIdentifier: "request-1",

			Payload: {
				Items: [
					{ label: "Sync", iconPath: { id: "sync~spin" } },

					{
						label: "File",

						iconPath: {
							scheme: "file",

							path: "/C:/app/Static/extensions/foo/icon.svg",
						},
					},

					{ label: "Theme", iconPath: { id: "symbol-method" } },

					"Plain",
				],

				Options: {},
			},
		});

		expect(QuickInput.createQuickPick).toHaveBeenCalledTimes(1);

		expect(Picker.items).toHaveLength(4);

		expect(Picker.items[0].iconClass).toBe(
			"codicon codicon-sync codicon-modifier-spin",
		);

		expect(Picker.items[0].iconPath).toBeUndefined();

		const FileIcon = Picker.items[1].iconPath;

		expect(FileIcon.dark).toMatchObject({
			scheme: "file",

			path: "/C:/app/Static/extensions/foo/icon.svg",
		});

		expect(FileIcon.light).toBe(FileIcon.dark);

		expect(Picker.items[2].iconClass).toBe("codicon codicon-symbol-method");

		expect(Picker.items[3].label).toBe("Plain");

		expect(Picker.show).toHaveBeenCalledTimes(1);
	});
});
