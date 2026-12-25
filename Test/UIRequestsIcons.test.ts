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

import {
	CreateFakeBridge,
	CreateFakeURI,
	InstallFakeServices,
} from "./FakeBridge.js";

/** Build a fake workbench quick pick recording assigned items. */
const CreatePicker = () => ({
	canSelectMany: false,

	dispose: vi.fn(),

	ignoreFocusOut: false,

	items: [] as any[],

	matchOnDescription: false,

	matchOnDetail: false,

	onDidAccept: vi.fn(),

	onDidHide: vi.fn(),

	placeholder: "",

	selectedItems: [] as any[],

	show: vi.fn(),

	step: undefined as unknown,

	title: "",

	totalSteps: undefined as unknown,
});

afterEach(() => {
	InstallFakeServices(null);
});

describe("quick-pick icon mapping", () => {
	it("maps ThemeIcon modifiers and URI icon paths on one-shot quick picks", async () => {
		const { Emit, Register } = CreateFakeBridge();

		const Picker = CreatePicker();

		const QuickInput = { createQuickPick: vi.fn(() => Picker) };

		InstallFakeServices({ QuickInput, URI: CreateFakeURI() });

		await InstallUIRequests({
			Register,

			ResolveUIRequest: vi.fn(async () => undefined),

			ShowNotification: vi.fn(),
		});

		await Emit("sky://quickpick/show", {
			Payload: {
				Items: [
					{ iconPath: { id: "sync~spin" }, label: "Sync" },

					{
						iconPath: {
							path: "/C:/app/Static/extensions/foo/icon.svg",

							scheme: "file",
						},

						label: "File",
					},

					{ iconPath: { id: "symbol-method" }, label: "Theme" },

					"Plain",
				],

				Options: {},
			},

			RequestIdentifier: "request-1",
		});

		expect(QuickInput.createQuickPick).toHaveBeenCalledTimes(1);

		expect(Picker.items).toHaveLength(4);

		expect(Picker.items[0].iconClass).toBe(
			"codicon codicon-sync codicon-modifier-spin",
		);

		expect(Picker.items[0].iconPath).toBeUndefined();

		const FileIcon = Picker.items[1].iconPath;

		expect(FileIcon.dark).toMatchObject({
			path: "/C:/app/Static/extensions/foo/icon.svg",

			scheme: "file",
		});

		expect(FileIcon.light).toBe(FileIcon.dark);

		expect(Picker.items[2].iconClass).toBe("codicon codicon-symbol-method");

		expect(Picker.items[3].label).toBe("Plain");

		expect(Picker.show).toHaveBeenCalledTimes(1);
	});
});
