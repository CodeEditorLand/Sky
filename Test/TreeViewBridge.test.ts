/**
 * # Sky/Test/TreeViewBridge.test.ts: behavior tests for the tree-view bridge.
 *
 * @module Test/TreeViewBridge
 *
 * ## Contract
 *
 * - `NormalizeTreeViewBadge`, `NormalizeTreeViewMessage` and
 *   `TreeItemHandles` normalize the wire shapes the workbench reads.
 * - `FindTreeItemByHandle`, `ApplyTreeViewExpanded`, `SetTreeViewSelection`,
 *   `RevealTreeViewItem` and `ApplyTreeViewUIState` operate on the live
 *   `ITreeView` descriptor: reveal expands ancestors and honours
 *   `select`/`focus`/`expand`, and the UI-state channels set badge/message/
 *   title/restore-state/expansion/selection.
 * - `InstallTreeView` attaches a data provider on `cel:tree-view:create`,
 *   fetches children through `MountainIPCInvoke` `tree:getChildren`, converts
 *   the wire item's icon pair into light `icon` / dark `iconDark` components
 *   (each falling back to the other half, and a bare id into `themeIcon`) and relays
 *   `cel:tree-view:items`; a create before the view resolves parks the view id
 *   and attaches on `cel:services-ready`; `cel:tree-view:dispose` clears the
 *   provider.
 * - Cocoon's `TreeItemOf` preserves the vanilla `{ light, dark }` icon pair as
 *   `icon` + `iconDark` (cross-package contract check; Cocoon is not executed
 *   from Sky's test runner).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake tree view exposes only the descriptor surface the installer
 *   writes; Monaco's tree renderer is not executed.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import {
	ApplyTreeViewExpanded,
	ApplyTreeViewUIState,
	FindTreeItemByHandle,
	NormalizeTreeViewBadge,
	NormalizeTreeViewMessage,
	RevealTreeViewItem,
	SetTreeViewSelection,
	TreeItemHandles,
} from "../Source/Function/Sky/Bridge/InstallTreeView.js";

import InstallTreeView from "../Source/Function/Sky/Bridge/InstallTreeView.js";

import { InstallTreeViewDOM } from "../Source/Function/Sky/Bridge/Function/InstallSkyBridge.js";

import {
	CreateFakeURI,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
} from "./FakeBridge.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const TreeItemOf = fs.readFileSync(
	path.join(
		LandRoot,

		"Element/Cocoon/Source/Protocol/Reverse/Tree/Function/TreeItemOf.ts",
	),

	"utf8",
);

const BuildTree = (): any => {
	const TreeView: any = {
		expand: vi.fn(async () => undefined),

		reveal: vi.fn(),

		setFocus: vi.fn(),

		setSelection: vi.fn(),

		tree: { collapse: vi.fn() },
	};

	const Parent: any = { handle: "parent", parent: undefined };

	const Child: any = { handle: "child", parent: Parent };

	Parent.children = [Child];

	TreeView.root = { children: [Parent] };

	TreeView.expand.mockResolvedValue(undefined);

	return { Child, Parent, TreeView };
};

describe("tree-view wire normalization", () => {
	it("normalizes badges, messages and handles", () => {
		expect(NormalizeTreeViewBadge(3)).toEqual({ value: 3 });

		expect(NormalizeTreeViewBadge("7")).toEqual({ value: 7 });

		expect(NormalizeTreeViewBadge("none")).toBeUndefined();

		expect(NormalizeTreeViewBadge({ tooltip: "tool", value: "2" })).toEqual(
			{ tooltip: "tool", value: 2 },
		);

		expect(NormalizeTreeViewMessage({ value: "markdown" })).toBe(
			"markdown",
		);

		expect(NormalizeTreeViewMessage(null)).toBeUndefined();

		expect(
			TreeItemHandles(["a", { handle: "b" }, "", { handle: "" }, 4]),
		).toEqual(["a", "b"]);
	});

	it("finds loaded items and applies expand/selection/reveal", () => {
		const { Child, Parent, TreeView } = BuildTree();

		expect(FindTreeItemByHandle(TreeView, "child")).toBe(Child);

		expect(FindTreeItemByHandle(TreeView, "missing")).toBeUndefined();

		expect(ApplyTreeViewExpanded(TreeView, "parent", true)).toBe(true);

		expect(TreeView.expand).toHaveBeenCalledWith([Parent]);

		expect(ApplyTreeViewExpanded(TreeView, "parent", false)).toBe(true);

		expect(TreeView.tree.collapse).toHaveBeenCalledWith(Parent, false);

		expect(SetTreeViewSelection(TreeView, ["child"])).toBe(true);

		expect(TreeView.setSelection).toHaveBeenCalledWith([Child]);

		expect(SetTreeViewSelection(TreeView, [])).toBe(false);

		expect(
			RevealTreeViewItem(TreeView, "child", {
				expand: 1,
				focus: true,
				select: true,
			}),
		).toBe(true);

		expect(TreeView.reveal).toHaveBeenCalledWith(Child);

		expect(TreeView.setSelection).toHaveBeenLastCalledWith([Child]);

		expect(TreeView.setFocus).toHaveBeenCalledWith(Child);

		expect(TreeView.expand).toHaveBeenCalledWith([Parent]);

		expect(TreeView.expand).toHaveBeenCalledWith([Child]);

		expect(RevealTreeViewItem(TreeView, "missing", {})).toBe(false);
	});

	it("applies the UI-state channels to the exposed tree view", () => {
		const { TreeView } = BuildTree();

		const GetServices = () => ({ TreeViewByViewId: () => TreeView });

		expect(
			ApplyTreeViewUIState(GetServices, "sky://tree-view/set-badge", {
				badge: 5,

				viewId: "v",
			}),
		).toBe(true);

		expect(TreeView.badge).toEqual({ value: 5 });

		expect(
			ApplyTreeViewUIState(GetServices, "sky://tree-view/set-message", {
				message: { value: "empty" },

				viewId: "v",
			}),
		).toBe(true);

		expect(TreeView.message).toBe("empty");

		expect(
			ApplyTreeViewUIState(GetServices, "sky://tree-view/set-title", {
				description: "desc",

				title: "title",

				viewId: "v",
			}),
		).toBe(true);

		expect(TreeView.title).toBe("title");

		expect(TreeView.description).toBe("desc");

		expect(
			ApplyTreeViewUIState(
				GetServices,

				"sky://tree-view/restore-state",

				{
					state: {
						Badge: 9,
						Description: "restored",
						Title: "restored title",
					},

					viewId: "v",
				},
			),
		).toBe(true);

		expect(TreeView.title).toBe("restored title");

		expect(TreeView.badge).toEqual({ value: 9 });

		expect(
			ApplyTreeViewUIState(
				GetServices,

				"sky://tree-view/selection-changed",

				{
					selectedHandles: ["child"],

					viewId: "v",
				},
			),
		).toBe(true);

		expect(TreeView.setSelection).toHaveBeenCalledWith([
			expect.objectContaining({ handle: "child" }),
		]);

		expect(
			ApplyTreeViewUIState(GetServices, "sky://tree-view/unknown", {
				viewId: "v",
			}),
		).toBe(false);

		expect(
			ApplyTreeViewUIState(GetServices, "sky://tree-view/set-badge", {}),
		).toBe(false);
	});
});

describe("tree-view installer behavior", () => {
	it("attaches a data provider, fetches children and emits the icon pair", async () => {
		const { Dispatched, Document } = InstallFakeDOM();

		const URI = CreateFakeURI();

		const TreeView: any = {};

		const Services: Record<string, unknown> = {
			TreeViewByViewId: (ViewID: string) =>
				ViewID === "view" ? TreeView : null,

			URI,
		};

		InstallFakeServices(Services);

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "tree:getChildren") {
				return {
					items: [
						{
							handle: "h1",

							icon: "/icons/light.svg",

							iconDark: "/icons/dark.svg",

							isCollapsed: true,

							label: "One",
						},
					],
				};
			}

			if (Args?.method === "tree:hasResolve") return { hasResolve: true };

			return undefined;
		});

		await InstallTreeView({
			GetServices: () => Services as any,

			Invoke,
		});

		Document.Dispatch("cel:tree-view:create", { viewId: "view" });

		expect(TreeView.dataProvider).toBeDefined();

		await Flush();

		expect(TreeView.hasResolve).toBe(true);

		const Items = await TreeView.dataProvider.getChildren();

		expect(Invoke).toHaveBeenCalledWith("MountainIPCInvoke", {
			method: "tree:getChildren",

			params: [{ treeItemHandle: "", viewId: "view" }],
		});

		expect(Items).toHaveLength(1);

		expect(Items[0].label).toEqual({ label: "One" });

		expect(Items[0].collapsibleState).toBe(1);

		expect(Items[0].icon).toEqual(URI.parse("/icons/light.svg").toJSON());

		expect(Items[0].iconDark).toEqual(
			URI.parse("/icons/dark.svg").toJSON(),
		);

		expect(Items[0].iconDarkName).toBe("/icons/dark.svg");

		expect(Items[0].iconName).toBe("/icons/light.svg");

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "document" &&
					Event.Type === "cel:tree-view:items",
			),
		).toBe(true);

		Document.Dispatch("cel:tree-view:dispose", { viewId: "view" });

		expect(TreeView.dataProvider).toBeUndefined();
	});

	it("falls back across themes for a single tree icon and keeps theme icons", async () => {
		const { Document } = InstallFakeDOM();

		const URI = CreateFakeURI();

		const TreeView: any = {};

		const Services: Record<string, unknown> = {
			TreeViewByViewId: (ViewID: string) =>
				ViewID === "view" ? TreeView : null,

			URI,
		};

		InstallFakeServices(Services);

		const Invoke = vi.fn(async (Command: string, Args?: any) => {
			if (Command !== "MountainIPCInvoke") return undefined;

			if (Args?.method === "tree:getChildren") {
				return {
					items: [
						{
							handle: "single",

							icon: "/icons/only.svg",

							label: "Single",
						},

						{
							handle: "theme",

							icon: "$(symbol-method)",

							label: "Theme",
						},

						{
							handle: "colored",

							icon: "error",

							label: "Colored",

							themeIcon: {
								color: { id: "problemsErrorIcon.foreground" },
							},
						},
					],
				};
			}

			return undefined;
		});

		await InstallTreeView({
			GetServices: () => Services as any,

			Invoke,
		});

		Document.Dispatch("cel:tree-view:create", { viewId: "view" });

		await Flush();

		const Items = await TreeView.dataProvider.getChildren();

		expect(Items[0].icon).toEqual(URI.parse("/icons/only.svg").toJSON());

		expect(Items[0].iconDark).toEqual(
			URI.parse("/icons/only.svg").toJSON(),
		);

		expect(Items[0].iconDarkName).toBeUndefined();

		expect(Items[1].themeIcon).toEqual({ id: "symbol-method" });

		expect(Items[2].themeIcon).toEqual({
			color: { id: "problemsErrorIcon.foreground" },

			id: "error",
		});

		Document.Dispatch("cel:tree-view:dispose", { viewId: "view" });
	});

	it("retries a pending attach on cel:services-ready", async () => {
		vi.useFakeTimers();

		try {
			const { Document, Window } = InstallFakeDOM();

			let TreeView: any = null;

			const Services: Record<string, unknown> = {
				TreeViewByViewId: () => TreeView,

				Views: { onDidChangeViewVisibility: vi.fn() },
			};

			InstallFakeServices(Services);

			const Invoke = vi.fn(async () => undefined);

			await InstallTreeView({
				GetServices: () => Services as any,

				Invoke,
			});

			Document.Dispatch("cel:tree-view:create", { viewId: "pending" });

			TreeView = {};

			Window.Dispatch("cel:services-ready", undefined);

			expect(TreeView.dataProvider).toBeDefined();
		} finally {
			vi.clearAllTimers();

			vi.useRealTimers();
		}
	});

	it("retains tree-view create options until the view resolves", () => {
		const { Document, Window } = InstallFakeDOM();

		let TreeView: any = null;

		const Services: Record<string, unknown> = {
			TreeViewByViewId: () => TreeView,
		};

		InstallFakeServices(Services);

		const Cleanup = InstallTreeViewDOM();

		try {
			Document.Dispatch("cel:tree-view:create", {
				options: {
					canSelectMany: true,

					dragMimeTypes: ["text/uri-list"],

					hasHandleDrag: true,

					manuallyManageCheckboxes: true,

					showCollapseAll: true,
				},

				viewId: "late",
			});

			// The view is not registered yet: options are parked, not dropped.
			expect(TreeView).toBeNull();

			TreeView = {};

			Window.Dispatch("cel:services-ready", undefined);

			expect(TreeView.showCollapseAllAction).toBe(true);

			expect(TreeView.canSelectMany).toBe(true);

			expect(TreeView.manuallyManageCheckboxes).toBe(true);

			expect(TreeView.dragAndDropController).toBeDefined();

			expect(typeof TreeView.dragAndDropController.handleDrag).toBe(
				"function",
			);

			Document.Dispatch("cel:tree-view:dispose", { viewId: "late" });

			expect(TreeView.dragAndDropController).toBeUndefined();
		} finally {
			Cleanup();
		}
	});

	it("Cocoon preserves the {light,dark} tree icon pair as icon + iconDark", () => {
		for (const Token of [
			"const IconPair =",

			'("light" in Item.icon || "dark" in Item.icon)',

			"const IconDark = IconStringOf(Item.iconDark ?? IconPair?.dark);",

			"iconDark: IconDark.length > 0 ? IconDark : undefined,",
		]) {
			expect(TreeItemOf, Token).toContain(Token);
		}
	});
});
