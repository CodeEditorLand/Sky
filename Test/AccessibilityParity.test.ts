/**
 * # Sky/Test/AccessibilityParity.test.ts: unit contract for the renderer-local accessibility gap filler.
 *
 * @module Test/AccessibilityParity
 *
 * ## Contract
 *
 * - `PatchProgressBar` moves `role="progressbar"` from the outer track to the
 *   inner bar, preserves upstream ARIA values and mirrors the tooltip into
 *   `aria-valuetext`.
 * - The accessible name is derived from stock-localized DOM text:
 *   `ResolveProgressAccessibleName` reads the walkthrough category title
 *   (`h3.category-title`) first, falls back to the localized progress tooltip
 *   (`title`), and never fabricates a hardcoded English label.
 * - `WrapListItems` wraps non-`li` children in `li` and leaves existing `li`
 *   children (start/recent lists) untouched.
 * - `StripTabActionTabIndex` removes `tabindex` from tab-action descendants at
 *   rest while keeping the focused action's temporary tab stop; `ClearTabActionTabIndex`
 *   clears every tab-action tab stop.
 * - `FocusTabAction` / `HandleAccessibilityKeyDown` move plain Tab from a
 *   focused tab into its first enabled action, and skip hidden action bars,
 *   disabled actions, modifier keys and Shift+Tab.
 *
 * ## Limits
 *
 * - Uses small hand-built DOM fakes; no browser, MutationObserver or upstream
 *   workbench is executed here.
 */

import { describe, expect, it } from "vitest";

import {
	ClearTabActionTabIndex,
	FocusTabAction,
	HandleAccessibilityKeyDown,
	PatchProgressBar,
	ResolveProgressAccessibleName,
	StripTabActionTabIndex,
	WrapListItems,
} from "../Source/Function/Sky/Bridge/InstallAccessibility.js";

type FakeElement = {
	tagName: string;

	attributes: Map<string, string>;

	children: FakeElement[];

	parentElement: FakeElement | null;

	textContent?: string;

	classList: { contains: (name: string) => boolean };

	getAttribute: (name: string) => string | null;

	setAttribute: (name: string, value: string) => void;

	removeAttribute: (name: string) => void;

	hasAttribute: (name: string) => boolean;

	appendChild: (child: FakeElement) => void;

	focus: () => void;

	closest?: (selector: string) => FakeElement | null;

	matches?: (selector: string) => boolean;

	querySelector?: (selector: string) => FakeElement | null;

	querySelectorAll?: (selector: string) => FakeElement[];
};

const CreateElement = (
	options: {
		tagName?: string;

		classes?: string[];

		attributes?: Record<string, string>;

		focus?: () => void;

		textContent?: string;
	} = {},
): FakeElement => {
	const Attributes = new Map<string, string>(
		Object.entries(options.attributes ?? {}),
	);

	const Classes = new Set<string>(options.classes ?? []);

	const Element: FakeElement = {
		appendChild: (child) => {
			if (child.parentElement) {
				const Index = child.parentElement.children.indexOf(child);

				if (Index >= 0) child.parentElement.children.splice(Index, 1);
			}

			Element.children.push(child);

			child.parentElement = Element;
		},

		attributes: Attributes,

		children: [],

		classList: { contains: (name) => Classes.has(name) },

		closest: () => null,

		focus: options.focus ?? (() => {}),

		getAttribute: (name) =>
			Attributes.has(name) ? Attributes.get(name)! : null,

		hasAttribute: (name) => Attributes.has(name),

		matches: () => false,

		parentElement: null,

		querySelector: () => null,

		querySelectorAll: () => [],

		removeAttribute: (name) => {
			Attributes.delete(name);
		},

		setAttribute: (name, value) => {
			Attributes.set(name, String(value));
		},

		tagName: options.tagName ?? "DIV",

		textContent: options.textContent,
	};

	return Element;
};

describe("AccessibilityParity", () => {
	it("moves progressbar semantics onto the inner bar and derives the name from the localized category title", () => {
		const Title = CreateElement({
			tagName: "H3",
			textContent: "Get Started with VS Code",
		});

		const Category = CreateElement({
			classes: ["getting-started-category"],
		});

		Category.querySelector = (selector) =>
			selector === ".category-title" ? Title : null;

		const Inner = CreateElement({
			attributes: {
				"aria-valuemax": "5",
				"aria-valuemin": "0",
				"aria-valuenow": "1",
				title: "1 of 5 steps complete",
			},
			classes: ["progress-bar-inner"],
		});

		const Outer = CreateElement({
			attributes: { role: "progressbar" },
			classes: ["progress-bar-outer"],
		});

		Outer.querySelector = (selector) =>
			selector === ".progress-bar-inner" ? Inner : null;

		Outer.closest = () => Outer;

		Inner.closest = (selector) =>
			selector === ".progress-bar-outer"
				? Outer
				: selector === ".getting-started-category"
					? Category
					: null;

		PatchProgressBar(Outer as unknown as HTMLElement);

		expect(Outer.hasAttribute("role")).toBe(false);

		expect(Inner.getAttribute("role")).toBe("progressbar");

		expect(Inner.getAttribute("aria-label")).toBe(
			"Get Started with VS Code",
		);

		expect(Inner.getAttribute("aria-valuemin")).toBe("0");

		expect(Inner.getAttribute("aria-valuenow")).toBe("1");

		expect(Inner.getAttribute("aria-valuemax")).toBe("5");

		expect(Inner.getAttribute("aria-valuetext")).toBe(
			"1 of 5 steps complete",
		);

		// Idempotent: a later observer pass does not overwrite the name or values.
		PatchProgressBar(Inner as unknown as HTMLElement);

		expect(Inner.getAttribute("aria-label")).toBe(
			"Get Started with VS Code",
		);

		expect(Inner.getAttribute("aria-valuenow")).toBe("1");
	});

	it("falls back to the localized progress tooltip and never hardcodes an English label", () => {
		const Inner = CreateElement({
			attributes: { title: "0 of 4 steps complete" },
			classes: ["progress-bar-inner"],
		});

		Inner.closest = () => null;

		expect(
			ResolveProgressAccessibleName(Inner as unknown as HTMLElement),
		).toBe("0 of 4 steps complete");

		const Bare = CreateElement({ classes: ["progress-bar-inner"] });

		Bare.closest = () => null;

		expect(
			ResolveProgressAccessibleName(Bare as unknown as HTMLElement),
		).toBe("");
	});

	it("fills initial value range when the inner bar has no ARIA values yet", () => {
		const Inner = CreateElement({ classes: ["progress-bar-inner"] });

		const Outer = CreateElement({
			attributes: { role: "progressbar" },
			classes: ["progress-bar-outer"],
		});

		Outer.querySelector = () => Inner;

		Outer.closest = () => Outer;

		Inner.closest = () => Outer;

		PatchProgressBar(Outer as unknown as HTMLElement);

		expect(Inner.getAttribute("aria-valuemin")).toBe("0");

		expect(Inner.getAttribute("aria-valuenow")).toBe("0");

		expect(Inner.getAttribute("aria-valuemax")).toBe("0");

		expect(Inner.hasAttribute("aria-valuetext")).toBe(false);

		expect(Inner.hasAttribute("aria-label")).toBe(false);
	});

	it("wraps non-li list children in li and leaves existing li items alone", () => {
		const Button = CreateElement({ tagName: "BUTTON" });

		const Footer = CreateElement({ tagName: "SPAN" });

		const Existing = CreateElement({ tagName: "LI" });

		const List = {
			children: [Button, Footer, Existing],
			insertBefore(Item: FakeElement, Before: FakeElement) {
				this.children.splice(this.children.indexOf(Before), 0, Item);

				Item.parentElement = this as unknown as FakeElement;
			},
		};

		Button.parentElement = List as unknown as FakeElement;

		Footer.parentElement = List as unknown as FakeElement;

		Existing.parentElement = List as unknown as FakeElement;

		const Doc = {
			createElement: (tag: string) =>
				CreateElement({ tagName: tag.toUpperCase() }),
		};

		WrapListItems(
			List as unknown as HTMLElement,

			Doc as unknown as Document,
		);

		expect(List.children.map((Child) => Child.tagName)).toEqual([
			"LI",

			"LI",

			"LI",
		]);

		expect(List.children[0].children).toEqual([Button]);

		expect(List.children[1].children).toEqual([Footer]);

		expect(List.children[2]).toBe(Existing);

		// Second pass is a no-op.
		WrapListItems(
			List as unknown as HTMLElement,

			Doc as unknown as Document,
		);

		expect(List.children.map((Child) => Child.tagName)).toEqual([
			"LI",

			"LI",

			"LI",
		]);
	});

	it("removes resting tab-action tabindex while keeping the focused action", () => {
		const Focused = CreateElement({ attributes: { tabindex: "0" } });

		const Other = CreateElement({ attributes: { tabindex: "0" } });

		const Tab = CreateElement({ attributes: { tabindex: "0" } });

		const Root = {
			querySelectorAll: () => [Focused, Other],
		};

		const Doc = { activeElement: Focused };

		StripTabActionTabIndex(
			Root as unknown as ParentNode,

			Doc as unknown as Document,
		);

		expect(Focused.hasAttribute("tabindex")).toBe(true);

		expect(Other.hasAttribute("tabindex")).toBe(false);

		expect(Tab.hasAttribute("tabindex")).toBe(true);

		Doc.activeElement = Tab;

		StripTabActionTabIndex(
			Root as unknown as ParentNode,

			Doc as unknown as Document,
		);

		expect(Focused.hasAttribute("tabindex")).toBe(false);

		Focused.setAttribute("tabindex", "0");

		ClearTabActionTabIndex(Root as unknown as ParentNode);

		expect(Focused.hasAttribute("tabindex")).toBe(false);
	});

	it("moves Tab from the focused tab into the first enabled action", () => {
		let ActionFocused = false;

		const Disabled = CreateElement({
			attributes: { tabindex: "0" },
			classes: ["action-label", "disabled"],
		});

		const Action = CreateElement({
			attributes: { role: "button" },
			classes: ["action-label"],
			focus: () => {
				ActionFocused = true;
			},
		});

		const Actions = {
			querySelectorAll: (selector: string) =>
				selector === ".action-label" ? [Disabled, Action] : [],
		};

		const Tab = CreateElement({
			attributes: { role: "tab" },
			classes: ["tab", "active"],
		});

		Tab.matches = (selector) => selector === '.tab[role="tab"]';

		Tab.querySelector = (selector) =>
			selector === ".tab-actions"
				? (Actions as unknown as FakeElement)
				: null;

		expect(FocusTabAction(Tab as unknown as HTMLElement)).toBe(true);

		expect(ActionFocused).toBe(true);

		expect(Action.getAttribute("tabindex")).toBe("0");

		expect(Disabled.hasAttribute("tabindex")).toBe(true);

		let Prevented = false;

		const Event = {
			altKey: false,
			ctrlKey: false,
			key: "Tab",
			metaKey: false,
			preventDefault: () => {
				Prevented = true;
			},
			shiftKey: false,
		};

		Action.removeAttribute("tabindex");

		ActionFocused = false;

		expect(
			HandleAccessibilityKeyDown(
				Event as unknown as KeyboardEvent,

				{ activeElement: Tab } as unknown as Document,
			),
		).toBe(true);

		expect(Prevented).toBe(true);

		expect(ActionFocused).toBe(true);

		expect(Action.getAttribute("tabindex")).toBe("0");
	});

	it("skips hidden action bars, disabled actions, modifiers and Shift+Tab", () => {
		const Action = CreateElement({ classes: ["action-label"] });

		const Actions = { querySelectorAll: () => [Action] };

		const CreateTab = (classes: string[]) => {
			const Tab = CreateElement({ attributes: { role: "tab" }, classes });

			Tab.matches = (selector) => selector === '.tab[role="tab"]';

			Tab.querySelector = (selector) =>
				selector === ".tab-actions"
					? (Actions as unknown as FakeElement)
					: null;

			return Tab;
		};

		expect(
			FocusTabAction(
				CreateTab([
					"tab",

					"close-action-off",
				]) as unknown as HTMLElement,
			),
		).toBe(false);

		expect(
			FocusTabAction(
				CreateTab(["tab", "sticky-compact"]) as unknown as HTMLElement,
			),
		).toBe(false);

		expect(
			FocusTabAction(
				CreateElement({ classes: ["tab"] }) as unknown as HTMLElement,
			),
		).toBe(false);

		const DisabledAction = CreateElement({
			attributes: { "aria-disabled": "true" },
			classes: ["action-label"],
		});

		Actions.querySelectorAll = () => [DisabledAction];

		expect(
			FocusTabAction(
				CreateTab(["tab", "active"]) as unknown as HTMLElement,
			),
		).toBe(false);

		Actions.querySelectorAll = () => [Action];

		expect(
			HandleAccessibilityKeyDown(
				{
					altKey: false,
					ctrlKey: false,
					key: "Tab",
					metaKey: false,
					preventDefault: () => {},
					shiftKey: true,
				} as unknown as KeyboardEvent,

				{
					activeElement: CreateTab(["tab", "active"]),
				} as unknown as Document,
			),
		).toBe(false);

		expect(Action.hasAttribute("tabindex")).toBe(false);
	});
});
