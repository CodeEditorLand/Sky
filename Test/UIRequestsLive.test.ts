/**
 * # Sky/Test/UIRequestsLive.test.ts: runtime tests for live quick-input snapshots and message hints.
 *
 * @module Test/UIRequestsLive
 *
 * ## Contract
 *
 * - Live quick-pick and input-box `createOrUpdate` snapshots apply
 *   `valueSelection` as a non-negative integer pair and `busy` as a boolean,
 *   including falsy values (`[0, 0]`, `busy: false`); malformed pairs/flags
 *   are ignored and `null` clears the field.
 * - A modal `showMessage` request forwards `useCustom` as `custom: true` to
 *   `__CEL_SERVICES__.Dialog.prompt` (camelCase and PascalCase hints), keeps
 *   the detail/buttons, and resolves the pressed button title.
 * - `notificationId` remains typed in `Services.d.ts` and the bridge documents
 *   why `INotificationService.notify` cannot carry it (telemetry-only helper
 *   is not exposed through `__CEL_SERVICES__`).
 * - The generated Sky `Window.d.ts` mirrors `valueSelection`/`busy` on both
 *   `Session_QuickPickSession_Struct` and `Session_InputBoxSession_Struct`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses recording fake quick-input widgets and a fake dialog service; the
 *   real workbench widgets and notification service are not executed.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it, vi } from "vitest";

import InstallUIRequests from "../Source/Function/Sky/Bridge/InstallUIRequests.js";

import {
	CreateFakeBridge,
	CreateFakeURI,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

/** Build a fake live workbench quick pick recording assigned fields. */
const CreateLivePicker = () => ({
	activeItems: [] as any[],

	busy: false as boolean | undefined,

	buttons: [] as any[],

	dispose: vi.fn(),

	hide: vi.fn(),

	items: [] as any[],

	onDidAccept: vi.fn(),

	onDidChangeActive: vi.fn(),

	onDidChangeSelection: vi.fn(),

	onDidChangeValue: vi.fn(),

	onDidHide: vi.fn(),

	onDidTriggerButton: vi.fn(),

	onDidTriggerItemButton: vi.fn(),

	placeholder: "",

	selectedItems: [] as any[],

	show: vi.fn(),

	title: "",

	value: "",

	valueSelection: undefined as [number, number] | undefined,
});

/** Build a fake live workbench input box recording assigned fields. */
const CreateLiveInputBox = () => ({
	busy: false as boolean | undefined,

	dispose: vi.fn(),

	hide: vi.fn(),

	onDidAccept: vi.fn(),

	onDidChangeValue: vi.fn(),

	onDidHide: vi.fn(),

	onDidTriggerButton: vi.fn(),

	password: false,

	placeholder: "",

	prompt: "",

	show: vi.fn(),

	title: "",

	value: "",

	valueSelection: undefined as [number, number] | undefined,
});

afterEach(() => {
	InstallFakeServices(null);
});

describe("live quick-input snapshots", () => {
	it("applies valueSelection and busy on live quick picks and input boxes", async () => {
		InstallFakeDOM();

		const Picker = CreateLivePicker();

		const Box = CreateLiveInputBox();

		InstallFakeServices({
			QuickInput: {
				createInputBox: vi.fn(() => Box),

				createQuickPick: vi.fn(() => Picker),
			},

			URI: CreateFakeURI(),
		});

		const { Emit, Register } = CreateFakeBridge();

		await InstallUIRequests({
			Register,

			ResolveUIRequest: vi.fn(async () => undefined),

			ShowNotification: vi.fn(),
		});

		await Emit("sky://quickpick/show", {
			activeItems: [],

			busy: true,

			id: 11,

			items: [{ handle: 1, label: "One" }],

			selectedItems: [],

			title: "Pick",

			type: "quickPick",

			value: "hello",

			valueSelection: [1, 4],

			visible: false,
		});

		expect(Picker.valueSelection).toEqual([1, 4]);

		expect(Picker.busy).toBe(true);

		expect(Picker.items).toHaveLength(1);

		await Emit("sky://quickpick/show", {
			busy: false,

			id: 11,

			type: "quickPick",

			valueSelection: [0, 2],

			visible: false,
		});

		expect(Picker.valueSelection).toEqual([0, 2]);

		expect(Picker.busy).toBe(false);

		// Malformed snapshot fields are ignored; prior values stay applied.
		await Emit("sky://quickpick/show", {
			busy: "yes",

			id: 11,

			type: "quickPick",

			valueSelection: [1],

			visible: false,
		});

		expect(Picker.valueSelection).toEqual([0, 2]);

		expect(Picker.busy).toBe(false);

		// Explicit nulls clear both fields.
		await Emit("sky://quickpick/show", {
			busy: null,

			id: 11,

			type: "quickPick",

			valueSelection: null,

			visible: false,
		});

		expect(Picker.valueSelection).toBeUndefined();

		expect(Picker.busy).toBeUndefined();

		await Emit("sky://input-box/show", {
			busy: true,

			id: 12,

			title: "Name",

			type: "inputBox",

			value: "abc",

			valueSelection: [1, 2],

			visible: false,
		});

		expect(Box.valueSelection).toEqual([1, 2]);

		expect(Box.busy).toBe(true);

		await Emit("sky://input-box/show", {
			busy: 1,

			id: 12,

			type: "inputBox",

			valueSelection: [-1, 2],

			visible: false,
		});

		expect(Box.valueSelection).toEqual([1, 2]);

		expect(Box.busy).toBe(true);
	});
});

describe("message option hints", () => {
	it("forwards useCustom to the modal Dialog.prompt and resolves the pressed title", async () => {
		InstallFakeDOM();

		const Prompt = vi.fn(async (Value: any) => ({
			result: Value.buttons[0]?.run?.() ?? null,
		}));

		InstallFakeServices({
			Dialog: { prompt: Prompt },
			URI: CreateFakeURI(),
		});

		const { Emit, Register } = CreateFakeBridge();

		const ResolveUIRequest = vi.fn(async () => undefined);

		await InstallUIRequests({
			Register,

			ResolveUIRequest,

			ShowNotification: vi.fn(),
		});

		await Emit("sky://ui/show-message-request", {
			Payload: {
				Message: "Continue?",

				Options: {
					actions: [
						{ title: "Proceed" },

						{ isCloseAffordance: true, title: "Cancel" },
					],

					detail: "More detail",

					modal: true,

					useCustom: true,
				},

				Severity: "info",
			},

			RequestIdentifier: "req-1",
		});

		expect(Prompt).toHaveBeenCalledTimes(1);

		const First = Prompt.mock.calls[0]![0] as any;

		expect(First.custom).toBe(true);

		expect(First.detail).toBe("More detail");

		expect(First.buttons.map((Button: any) => Button.label)).toEqual([
			"Proceed",
		]);

		expect(First.cancelButton.label).toBe("Cancel");

		await Flush();

		expect(ResolveUIRequest).toHaveBeenCalledWith("req-1", "Proceed");

		Prompt.mockClear();

		ResolveUIRequest.mockClear();

		await Emit("sky://ui/show-message-request", {
			Payload: {
				Message: "Second?",

				Options: {
					Actions: [{ title: "OK" }],

					Modal: true,

					UseCustom: true,
				},

				Severity: "warn",
			},

			RequestIdentifier: "req-2",
		});

		const Second = Prompt.mock.calls[0]![0] as any;

		expect(Second.custom).toBe(true);

		expect(Second.type).toBe("warning");

		await Flush();

		expect(ResolveUIRequest).toHaveBeenCalledWith("req-2", "OK");
	});

	it("keeps the message hints typed and forwards notificationId as the workbench notification id", () => {
		const Services = Read(
			"Element/Sky/Source/Function/Sky/Bridge/Services.d.ts",
		);

		// `Services.d.ts` is generated by Maintain Codegen Services; the
		// canonical bag types the hints in camelCase. The wire reader still
		// accepts the PascalCase variants dynamically (`ReadNotificationMessage`).
		for (const Marker of [
			"useCustom?: boolean;",

			"notificationId?: string;",
		]) {
			expect(Services, Marker).toContain(Marker);
		}

		const Source = Read(
			"Element/Sky/Source/Function/Sky/Bridge/Notification.ts",
		);

		for (const Marker of [
			'Prompt["custom"] = true;',

			"extensionNotificationTelemetry",

			"INotificationService.notify",

			'Payload["id"] = Message.Body.NotificationID;',
		]) {
			expect(Source, Marker).toContain(Marker);
		}
	});
});

describe("generated session snapshot types", () => {
	it("mirrors valueSelection and busy on both session structs", () => {
		const DTO = Read("Element/Sky/Source/Generated/DTO/Window.d.ts");

		const QuickPickStart = DTO.indexOf(
			"export interface Session_QuickPickSession_Struct",
		);

		const InputBoxStart = DTO.indexOf(
			"export interface Session_InputBoxSession_Struct",
		);

		const StateStart = DTO.indexOf("export type State_ColorThemeKind_Enum");

		expect(QuickPickStart).toBeGreaterThanOrEqual(0);

		expect(InputBoxStart).toBeGreaterThan(QuickPickStart);

		expect(StateStart).toBeGreaterThan(InputBoxStart);

		for (const Block of [
			DTO.slice(QuickPickStart, InputBoxStart),

			DTO.slice(InputBoxStart, StateStart),
		]) {
			expect(Block).toContain("valueSelection?: [number, number];");

			expect(Block).toContain("busy?: boolean;");
		}
	});
});
