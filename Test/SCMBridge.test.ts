/**
 * # Sky/Test/SCMBridge.test.ts: static wiring gate for the SCM bridge paths.
 *
 * @module Test/SCMBridge
 *
 * ## Contract
 *
 * - `SCM registers primary, secondary and contributed quick-diff providers`:
 *   `InstallSCM` calls `IQuickDiffService.addQuickDiffProvider` for all three
 *   kinds, keeps provider observables as real workbench `observableValue`s
 *   when exposed (live-derived `StaticObservable`s otherwise), and reports
 *   input-box value/selection and enablement/visibility updates.
 * - Input-box edits apply through `InputModel.applyEdits` so the undo stack is
 *   preserved.
 * - Mountain refuses unknown source-control provider handles with
 *   `InvalidArgument`.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Static source inspection only; it does not load the bridge or the
 *   workbench.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const SCM = Read("Element/Sky/Source/Function/Sky/Bridge/InstallSCM.ts");

const SCMProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/SourceControlManagementProvider.rs",
);

describe("Sky SCM bridge wiring", () => {
	it("SCM registers primary, secondary and contributed quick-diff providers", () => {
		for (const Token of [
			"addQuickDiffProvider",

			"QuickDiffService",

			"hasQuickDiffProvider",

			"hasSecondaryQuickDiffProvider",

			'kind: "primary"',

			'kind: "secondary"',

			'kind: "contributed"',

			"StaticObservable",

			"observableValue",

			"onInputBoxValueChange",

			"setSelectedSourceControl",

			"setInputBoxEnablement",

			"setInputBoxVisibility",
		]) {
			expect(SCM, Token).toContain(Token);
		}
	});

	it("SCM input-box edits apply through applyEdits", () => {
		for (const Marker of [
			"const ApplyEdits = (): boolean => {",

			'if (typeof InputModel?.applyEdits !== "function") return false;',

			"InputModel.applyEdits([",
		]) {
			expect(SCM, Marker).toContain(Marker);
		}
	});

	it("SCM refuses unknown provider handles", () => {
		for (const Marker of [
			'"Unknown source control provider handle: {}"',

			'ArgumentName:"ProviderHandle".into(),',
		]) {
			expect(SCMProvider, Marker).toContain(Marker);
		}
	});
});
