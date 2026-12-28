/**
 * # Sky/Test/AlertFallback.test.ts: runtime tests for non-empty popup/toast fallbacks.
 *
 * @module Test/AlertFallback
 *
 * ## Contract
 *
 * - `ResolveMessageText` never returns an empty body: trimmed message, else
 *   trimmed detail, else `FIDDEE needs your attention.`
 * - `ResolveMessageDetail` only returns the detail when a non-empty message
 *   exists, so a detail-only payload is shown once and never duplicated.
 * - `ResolveActionLabel` gives blank action titles a display fallback while
 *   `Notification` still reports the caller's original label to `OnAction`.
 * - `InstallSimpleRelays`' `NotificationShow` modal prompt and toast receive
 *   the resolved body/detail; `InstallUIRequests` resolves the same modal
 *   prompt, message actions and `window.confirm`/`window.prompt` fallbacks
 *   with non-empty text. Both notification paths normalize the ext-host
 *   `source` hint to the workbench `INotification.source` shape.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Uses a minimal in-test DOM for `Notification` and the bridge's fake DOM;
 *   no real workbench or WebView is exercised.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import InstallSimpleRelays from "../Source/Function/Sky/Bridge/InstallSimpleRelays.js";

import InstallUIRequests from "../Source/Function/Sky/Bridge/InstallUIRequests.js";

import Notification, {
	FALLBACK_MESSAGE,
	ResolveActionLabel,
	ResolveMessageDetail,
	ResolveMessageText,
} from "../Source/Function/Sky/Bridge/Notification.js";

import { Flush, InstallFakeDOM, InstallFakeServices } from "./FakeBridge.js";

type FakeElement = {

	tagName: string;

	style: { cssText: string };

	textContent: string;

	children: FakeElement[];

	parent: FakeElement | null;

	onclick: (() => void) | null;

	appendChild: (Child: FakeElement) => FakeElement;

	remove: () => void;
};

const MakeElement = (Tag: string): FakeElement => {

	const Element: FakeElement = {
		appendChild(Child: FakeElement): FakeElement {
			Child.parent = Element;

			Element.children.push(Child);

			return Child;
		},

		children: [],

		onclick: null,

		parent: null,

		remove(): void {
			if (!Element.parent) return;

			Element.parent.children = Element.parent.children.filter(
				(Each) => Each !== Element,
			);

			Element.parent = null;
		},

		style: { cssText: "" },

		tagName: Tag.toUpperCase(),

		textContent: "",
	};

	return Element;
};

const InstallMinimalDOM = (): { Body: FakeElement } => {

	const Body = MakeElement("body");

	(globalThis as any).document = {
		body: Body,

		createElement: (Tag: string) => MakeElement(Tag),

		dispatchEvent: () => true,

		getElementById: () => null,
	};

	return { Body };
};

const OriginalDocument = (globalThis as any).document;

const OriginalWindow = (globalThis as any).window;

const OriginalServices = (globalThis as any).__CEL_SERVICES__;

const RestoreGlobals = (): void => {

	if (OriginalDocument === undefined) delete (globalThis as any).document;

	else (globalThis as any).document = OriginalDocument;

	if (OriginalWindow === undefined) delete (globalThis as any).window;

	else (globalThis as any).window = OriginalWindow;

	if (OriginalServices === undefined)

		delete (globalThis as any).__CEL_SERVICES__;

	else (globalThis as any).__CEL_SERVICES__ = OriginalServices;
};

afterEach(() => {
	RestoreGlobals();

	vi.useRealTimers();
});

describe("message fallback helpers", () => {
	it("resolves a non-empty body from message, detail or the product fallback", () => {
		expect(ResolveMessageText("Save failed")).toBe("Save failed");

		expect(ResolveMessageText("  Save failed  ")).toBe("Save failed");

		expect(ResolveMessageText("", "Disk is full")).toBe("Disk is full");

		expect(ResolveMessageText("   ", "  Disk is full  ")).toBe(
			"Disk is full",
		);

		expect(ResolveMessageText("", "")).toBe(FALLBACK_MESSAGE);

		expect(ResolveMessageText("   ", "   ")).toBe(FALLBACK_MESSAGE);

		expect(ResolveMessageText(undefined)).toBe(FALLBACK_MESSAGE);

		expect(ResolveMessageText(null, null)).toBe(FALLBACK_MESSAGE);

		expect(FALLBACK_MESSAGE.length).toBeGreaterThan(0);
	});

	it("only keeps detail when a message exists, so detail is used once", () => {
		// Empty message + detail: promoted to the body, never duplicated.
		expect(ResolveMessageDetail("", "Disk is full")).toBeUndefined();

		expect(ResolveMessageDetail("   ", "  Disk is full  ")).toBeUndefined();

		// Message + detail: both kept (trimmed).
		expect(ResolveMessageDetail("Save failed", "  Disk is full  ")).toBe(
			"Disk is full",
		);

		// Blank detail is dropped even with a message.
		expect(ResolveMessageDetail("Save failed", "   ")).toBeUndefined();

		expect(ResolveMessageDetail("Save failed", undefined)).toBeUndefined();
	});

	it("gives blank action labels a display fallback", () => {
		expect(ResolveActionLabel("Retry", 0)).toBe("Retry");

		expect(ResolveActionLabel("  Retry  ", 0)).toBe("Retry");

		expect(ResolveActionLabel("", 0)).toBe("OK");

		expect(ResolveActionLabel("   ", 1)).toBe("Option 2");

		expect(ResolveActionLabel(undefined, 0, "Cancel")).toBe("Cancel");
	});
});

describe("Notification toast fallbacks", () => {
	it("renders a non-empty fallback for blank, whitespace or missing messages", () => {
		const { Body } = InstallMinimalDOM();

		const Show = Notification(() => null);

		for (const Message of ["", "   ", undefined as unknown as string]) {
			Show("info", Message);

			expect(Body.children.at(-1)!.textContent).toBe(FALLBACK_MESSAGE);
		}
	});

	it("keeps the caller's action label while showing a non-blank button", () => {
		vi.useFakeTimers();

		const { Body } = InstallMinimalDOM();

		const Show = Notification(() => null);

		const OnAction = vi.fn();

		Show("warning", "Choose", ["", "   ", "Retry"], OnAction);

		const ActionBar = Body.children[0]!.children[0]!;

		expect(ActionBar.children.map((Each) => Each.textContent)).toEqual([
			"OK",

			"Option 2",

			"Retry",
		]);

		// Clicking the blank-titled first action resolves the original label.
		ActionBar.children[0]!.onclick?.();

		expect(OnAction).toHaveBeenCalledWith("");

		expect(OnAction).toHaveBeenCalledTimes(1);
	});

	it("auto-dismisses with null after six seconds", () => {
		vi.useFakeTimers();

		const { Body } = InstallMinimalDOM();

		const Show = Notification(() => null);

		const OnAction = vi.fn();

		Show("info", "Saved", undefined, OnAction);

		expect(Body.children).toHaveLength(1);

		vi.advanceTimersByTime(6000);

		expect(Body.children).toHaveLength(0);

		expect(OnAction).toHaveBeenCalledWith(null);
	});
});

describe("InstallSimpleRelays NotificationShow fallbacks", () => {
	const RegisterHandlers = async () => {
		const Handlers = new Map<string, (Payload: any) => void>();

		await InstallSimpleRelays({
			Register: async (Channel, Handler) => {
				Handlers.set(Channel, Handler);
			},
		});

		return Handlers;
	};

	beforeEach(() => {
		InstallFakeDOM();
	});

	it("promotes detail-only modal messages and does not duplicate detail", async () => {
		const Prompt = vi.fn(async () => undefined);

		InstallFakeServices({ Dialog: { prompt: Prompt } });

		const Show = (await RegisterHandlers()).get("sky://notification/show")!;

		Show({
			detail: "Disk is full",
			message: "",
			options: { modal: true },
			severity: "error",
		});

		await Flush();

		expect(Prompt).toHaveBeenCalledTimes(1);

		const First = Prompt.mock.calls[0]![0] as Record<string, unknown>;

		expect(First["message"]).toBe("Disk is full");

		expect("detail" in First).toBe(false);

		expect(First["type"]).toBe("error");

		Show({
			detail: "Disk is full",
			message: "Save failed",
			options: { modal: true },
			severity: "warning",
		});

		await Flush();

		expect(Prompt).toHaveBeenLastCalledWith({
			detail: "Disk is full",

			message: "Save failed",

			type: "warning",
		});

		Show({
			detail: "   ",
			message: "  ",
			options: { modal: true },
			severity: "info",
		});

		await Flush();

		expect(Prompt).toHaveBeenLastCalledWith({
			message: FALLBACK_MESSAGE,

			type: "info",
		});
	});

	it("sends a non-empty body to the toast for blank messages", async () => {
		const Notify = vi.fn();

		InstallFakeServices({ Notification: { notify: Notify } });

		const Show = (await RegisterHandlers()).get("sky://notification/show")!;

		Show({ detail: "Disk is full", message: "", severity: "error" });

		expect(Notify).toHaveBeenLastCalledWith(
			expect.objectContaining({
				message: "Disk is full",

				severity: 3,
			}),
		);

		Show({ detail: "", message: "  ", severity: "info" });

		expect(Notify).toHaveBeenLastCalledWith(
			expect.objectContaining({
				message: FALLBACK_MESSAGE,

				severity: 1,
			}),
		);
	});

	it("normalizes the ext-host notification source for the toast", async () => {
		const Notify = vi.fn();

		InstallFakeServices({ Notification: { notify: Notify } });

		const Show = (await RegisterHandlers()).get("sky://notification/show")!;

		Show({
			message: "Saved",
			options: {
				source: { identifier: { value: "pub.ext" }, label: "My Ext" },
			},
			severity: "info",
		});

		expect(Notify).toHaveBeenLastCalledWith(
			expect.objectContaining({
				source: { id: "pub.ext", label: "My Ext" },
			}),
		);

		Show({ message: "Saved", severity: "info", source: "Plain Source" });

		expect(Notify).toHaveBeenLastCalledWith(
			expect.objectContaining({ source: "Plain Source" }),
		);

		Show({
			message: "Crashed",
			severity: "error",
			source: {
				identifier: { value: "nullExtensionDescription" },
				label: "Null Extension Description",
			},
		});

		expect(Notify).toHaveBeenLastCalledWith(
			expect.objectContaining({ source: undefined }),
		);
	});

	it("forwards notificationId as the workbench notification id for dedup", async () => {
		const Notify = vi.fn();

		InstallFakeServices({ Notification: { notify: Notify } });

		const Show = (await RegisterHandlers()).get("sky://notification/show")!;

		Show({
			message: "Indexing",

			notificationId: "indexing-progress",

			severity: "info",
		});

		expect(Notify).toHaveBeenLastCalledWith(
			expect.objectContaining({
				id: "indexing-progress",

				message: "Indexing",
			}),
		);

		// Nested options shape and surrounding whitespace normalize to the same id.
		Show({
			message: "Indexing",

			options: { notificationId: "  indexing-progress  " },

			severity: "info",
		});

		expect(Notify).toHaveBeenLastCalledWith(
			expect.objectContaining({ id: "indexing-progress" }),
		);

		// A blank hint is omitted rather than sent as an empty id.
		Show({ message: "No id", notificationId: "   ", severity: "info" });

		const Last = Notify.mock.calls[
			Notify.mock.calls.length - 1
		]![0] as Record<string, unknown>;

		expect("id" in Last).toBe(false);
	});

	it("maps passive notification actions to workbench primary actions and re-dispatches clicks", async () => {
		const Notify = vi.fn(() => ({
			onDidClose: () => ({ dispose: () => {} }),
		}));

		InstallFakeServices({ Notification: { notify: Notify } });

		const { Dispatched } = InstallFakeDOM();

		const Show = (await RegisterHandlers()).get("sky://notification/show")!;

		Show({
			actions: ["Retry", { isCloseAffordance: true, title: "Cancel" }],

			message: "Indexing failed",

			notificationId: "indexing-failed",

			severity: "error",
		});

		expect(Notify).toHaveBeenCalledTimes(1);

		const Payload = Notify.mock.calls[0]![0] as any;

		const Primary = Payload.actions?.primary ?? [];

		expect(Primary.map((Action: any) => Action.label)).toEqual([
			"Retry",

			"Cancel",
		]);

		expect(Primary[0].id).toBe("cel-msg-action-0");

		Primary[0].run();

		Primary[1].run();

		expect(Dispatched).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					Detail: {
						action: "Retry",
						id: "indexing-failed",
						index: 0,
					},

					Target: "document",

					Type: "cel:notification:action",
				}),

				expect.objectContaining({
					Detail: { action: null, id: "indexing-failed", index: 1 },

					Target: "document",

					Type: "cel:notification:action",
				}),
			]),
		);
	});
});

describe("InstallUIRequests message fallbacks", () => {
	const RegisterHandlers = async (
		ShowNotification: ReturnType<typeof vi.fn>,

		ResolveUIRequest: ReturnType<typeof vi.fn>,
	) => {
		const Handlers = new Map<string, (Payload: any) => void>();

		await InstallUIRequests({
			Register: async (Channel, Handler) => {
				Handlers.set(Channel, Handler);
			},

			ResolveUIRequest: ResolveUIRequest as any,

			ShowNotification: ShowNotification as any,
		});

		return Handlers;
	};

	beforeEach(() => {
		InstallFakeDOM();
	});

	it("renders a modal prompt with a non-empty body and detail only once", async () => {
		const Prompt = vi.fn(async () => ({ result: "Retry" }));

		const Resolve = vi.fn(async () => undefined);

		InstallFakeServices({ Dialog: { prompt: Prompt } });

		const Handle = (await RegisterHandlers(vi.fn(), Resolve)).get(
			"sky://ui/show-message-request",
		)!;

		Handle({
			Payload: {
				Message: "",

				Options: {
					Actions: [{ title: "Retry" }],

					detail: "Disk is full",

					modal: true,

					title: "   ",
				},

				Severity: "error",
			},

			RequestIdentifier: "req-detail-only",
		});

		await Flush();

		expect(Prompt).toHaveBeenCalledTimes(1);

		const First = Prompt.mock.calls[0]![0] as Record<string, any>;

		expect(First["message"]).toBe("Disk is full");

		expect("detail" in First).toBe(false);

		expect("title" in First).toBe(false);

		expect(First["type"]).toBe("error");

		expect(First["buttons"]).toHaveLength(1);

		expect(First["buttons"][0]["label"]).toBe("Retry");

		expect(Resolve).toHaveBeenCalledWith("req-detail-only", "Retry");

		Handle({
			Payload: {
				Message: "Save failed",

				Options: {
					Actions: [{ title: "Retry" }],

					detail: "Disk is full",

					modal: true,

					title: "  Save changes?  ",
				},

				Severity: "warning",
			},

			RequestIdentifier: "req-both",
		});

		await Flush();

		const Second = Prompt.mock.calls[1]![0] as Record<string, any>;

		expect(Second["message"]).toBe("Save failed");

		expect(Second["detail"]).toBe("Disk is full");

		expect(Second["title"]).toBe("Save changes?");

		expect(Second["type"]).toBe("warning");

		Handle({
			Payload: {
				Message: "",

				Options: {
					Actions: [{ title: "Retry" }],

					detail: "   ",

					modal: true,
				},

				Severity: "info",
			},

			RequestIdentifier: "req-blank",
		});

		await Flush();

		const Third = Prompt.mock.calls[2]![0] as Record<string, any>;

		expect(Third["message"]).toBe(FALLBACK_MESSAGE);

		expect("detail" in Third).toBe(false);
	});

	it("passes non-empty text to window.confirm and window.prompt", async () => {
		const ShowNotification = vi.fn();

		const Resolve = vi.fn(async () => undefined);

		InstallFakeServices({});

		const Confirm = vi.fn(() => true);

		const Prompt = vi.fn(() => "Retry");

		(globalThis as any).window.confirm = Confirm;

		(globalThis as any).window.prompt = Prompt;

		const Handle = (await RegisterHandlers(ShowNotification, Resolve)).get(
			"sky://ui/show-message-request",
		)!;

		Handle({
			Payload: {
				Message: "",

				Options: { Actions: [{ title: "Retry" }] },

				Severity: "error",
			},

			RequestIdentifier: "req-confirm",
		});

		await Flush();

		expect(Confirm).toHaveBeenCalledTimes(1);

		const ConfirmText = String(Confirm.mock.calls[0]![0]);

		expect(ConfirmText).toContain(FALLBACK_MESSAGE);

		expect(ConfirmText).toContain("(Retry)");

		expect(Resolve).toHaveBeenLastCalledWith("req-confirm", "Retry");

		Handle({
			Payload: {
				Message: "",

				Options: {
					Actions: [{ title: "Retry" }, { title: "Cancel" }],

					detail: "   ",
				},

				Severity: "error",
			},

			RequestIdentifier: "req-prompt",
		});

		await Flush();

		expect(Prompt).toHaveBeenCalledTimes(1);

		const PromptText = String(Prompt.mock.calls[0]![0]);

		expect(PromptText).toContain(FALLBACK_MESSAGE);

		expect(PromptText).toContain("Choose: Retry / Cancel");

		expect(Resolve).toHaveBeenLastCalledWith("req-prompt", "Retry");

		// A blank action title displays "OK" but resolves the original title.
		Prompt.mockReturnValueOnce("OK");

		Handle({
			Payload: {
				Message: "Pick one",

				Options: { Actions: [{ title: "" }, { title: "Cancel" }] },

				Severity: "info",
			},

			RequestIdentifier: "req-blank-action",
		});

		await Flush();

		expect(String(Prompt.mock.calls[1]![0])).toContain(
			"Choose: OK / Cancel",
		);

		expect(Resolve).toHaveBeenLastCalledWith("req-blank-action", "");
	});

	it("uses the fallback body for passive notifications without actions", async () => {
		const ShowNotification = vi.fn();

		InstallFakeServices({});

		(await RegisterHandlers(ShowNotification, vi.fn())).get(
			"sky://ui/show-message-request",
		)!({ detail: "   ", message: "   ", severity: "info" });

		expect(ShowNotification).toHaveBeenCalledWith(
			"info",

			FALLBACK_MESSAGE,

			undefined,
		);
	});

	it("forwards the normalized message source to the action notification", async () => {
		const Notify = vi.fn(() => ({
			onDidClose: vi.fn(() => ({ dispose: vi.fn() })),
		}));

		InstallFakeServices({ Notification: { notify: Notify } });

		(globalThis as any).window.setTimeout = vi.fn(() => 1);

		(globalThis as any).window.clearTimeout = vi.fn();

		const Resolve = vi.fn(async () => undefined);

		const Handle = (await RegisterHandlers(vi.fn(), Resolve)).get(
			"sky://ui/show-message-request",
		)!;

		Handle({
			Payload: {
				Message: "Saved",

				Options: {
					Actions: [{ title: "OK" }],

					source: {
						identifier: { value: "pub.ext" },
						label: "My Ext",
					},
				},

				Severity: "info",
			},

			RequestIdentifier: "req-source",
		});

		expect(Notify).toHaveBeenCalledWith(
			expect.objectContaining({
				source: { id: "pub.ext", label: "My Ext" },
			}),
		);
	});

	it("routes message-only requests through the workbench notification with source and severity", async () => {
		const Notify = vi.fn();

		InstallFakeServices({ Notification: { notify: Notify } });

		const Resolve = vi.fn(async () => undefined);

		const Handle = (await RegisterHandlers(vi.fn(), Resolve)).get(
			"sky://ui/show-message-request",
		)!;

		Handle({
			Payload: {
				Message: "JSON Language Server crashed",

				Options: {
					source: {
						identifier: { value: "vscode.json-language-features" },
						label: "JSON Language Features",
					},
				},

				Severity: "error",
			},

			RequestIdentifier: "req-message-only",
		});

		await Flush();

		expect(Notify).toHaveBeenCalledWith(
			expect.objectContaining({
				message: "JSON Language Server crashed",

				severity: 3,

				source: {
					id: "vscode.json-language-features",
					label: "JSON Language Features",
				},
			}),
		);

		expect(Resolve).toHaveBeenCalledWith("req-message-only", null);
	});
});
