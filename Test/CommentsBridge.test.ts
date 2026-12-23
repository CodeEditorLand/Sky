/**
 * # Sky/Test/CommentsBridge.test.ts: static wiring gate for the comments bridge paths.
 *
 * @module Test/CommentsBridge
 *
 * ## Contract
 *
 * - Comments replay: `InstallComments` fetches Mountain's full
 *   `sky:comments:snapshot` on install and on `cel:services-ready` (and
 *   `cel:comments:refresh`), applies `{ controllers, threads, activeThread }`
 *   through `ApplySeed(Answer, true)`, and keeps the local seed path;
 *   `CommentsProvider::CommentsSnapshot` builds that snapshot and
 *   `DispatchMatch` answers the command.
 * - Commenting ranges: `CommentsProvider::SendProvideCommentingRanges` sends
 *   `ExtHostComments$provideCommentingRanges`; `InstallComments` requests it
 *   with `[controllerHandle, uriComponents]`, caches per controller/document
 *   (`RangesRequested -> Provided -> Cached`), clears the cache on
 *   model-content/`updateCommentingRanges`/snapshot refresh, and handles
 *   notebook-cell comments through `getNotebookComments`.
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

const Comments = Read(
	"Element/Sky/Source/Function/Sky/Bridge/InstallComments.ts",
);

const CommentsProvider = Read(
	"Element/Mountain/Configuration/Source/Environment/CommentsProvider.rs",
);

const DispatchMatch = Read(
	"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/DispatchMatch.rs",
);

describe("Sky comment bridge wiring", () => {
	it("replays Mountain's comment snapshot on install and services-ready", () => {
		for (const Token of [
			'"sky:comments:snapshot"',

			"const FetchSnapshot =",

			"ApplySeed(Answer, true)",

			"await FetchSnapshot();",

			'"cel:services-ready"',

			'"cel:comments:refresh"',

			"CommentsThreadsChanged",

			"updateComments",
		]) {
			expect(Comments, Token).toContain(Token);
		}

		for (const Token of [
			"pub fn CommentsSnapshot",

			'"activeThread": ActiveThread',

			'"controllers": Controllers',

			'"threads": Threads',

			"CommentingRanges",
		]) {
			expect(CommentsProvider, Token).toContain(Token);
		}

		for (const Token of ['"sky:comments:snapshot"', "CommentsSnapshot("]) {
			expect(DispatchMatch, Token).toContain(Token);
		}
	});

	it("commenting ranges cache per controller/document with notebook handling", () => {
		for (const Marker of [
			"const ConvertCommentingRanges = (Answer: unknown): CommentingRangesSnapshot => {",

			"const CommentingRangesOf = async (",

			'"ExtHostComments$provideCommentingRanges",',

			'state: "RangesRequested" | "Provided" | "Cached";',

			"const Existing = Controller.rangeCache.get(ResourceText);",

			"Controller.rangeCache.set(ResourceText, Entry);",

			"getNotebookComments: async (Resource: unknown) => {",

			"Controller.rangeCache.clear();",

			"updateCommentingRanges",

			"const UriComponentsOf = (Value: unknown): any => {",
		]) {
			expect(Comments, Marker).toContain(Marker);
		}

		for (const Marker of [
			"pub async fn SendProvideCommentingRanges(",

			'"ExtHostComments$provideCommentingRanges".to_string(),',
		]) {
			expect(CommentsProvider, Marker).toContain(Marker);
		}
	});
});
