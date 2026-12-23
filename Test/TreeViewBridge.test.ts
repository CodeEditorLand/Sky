/**
 * # Sky/Test/TreeViewBridge.test.ts: static wiring gate for the tree view bridge paths.
 *
 * @module Test/TreeViewBridge
 *
 * ## Contract
 *
 * - Tree icon: Cocoon's `TreeItemOf` preserves a vanilla `{ light, dark }` pair
 *   as `icon` + `iconDark`; Sky's `ToTreeItem` emits the workbench
 *   `{ light, dark }` URI pair when both halves resolve and keeps
 *   `iconName`/`iconDarkName`.
 * - TreeView pending attach retries until the view resolves.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not execute the bridge, the
 *   workbench or Mountain.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const TreeView = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallTreeView.ts",
);

const Reverse = Read("Element/Cocoon/Source/Protocol/Reverse.ts");

describe("Sky tree view bridge wiring", () => {
	it("preserves the {light,dark} tree icon pair through Cocoon and Sky", () => {
		for (const Token of [
			"const IconPair =",

			'("light" in Item.icon || "dark" in Item.icon)',

			"const IconDark = IconStringOf(Item.iconDark ?? IconPair?.dark);",

			"iconDark: IconDark.length > 0 ? IconDark : undefined,",
		]) {
			expect(Reverse, Token).toContain(Token);
		}

		for (const Token of [
			"const IconDarkName =",

			"const DarkIcon = ResolveIcon(IconDarkName);",

			"dark: DarkIcon.Components,",

			"light: LightIcon.Components,",

			"icon: IconComponents,",

			"iconDark: DarkIcon.Components,",

			"iconDarkName: IconDarkName,",
		]) {
			expect(TreeView, Token).toContain(Token);
		}
	});

	it("tree view pending attach retries until the view resolves", () => {
		for (const Marker of [
			"const PendingAttach = new Set<string>();",

			"Views.onDidChangeViewVisibility(() => RetryPendingAttachments());",

			"const RetryPendingAttachments = (): void => {",

			"PendingAttach.add(ViewID);",

			"PendingAttach.delete(ViewID)",
		]) {
			expect(TreeView, Marker).toContain(Marker);
		}
	});
});
