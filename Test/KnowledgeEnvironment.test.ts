/**
 * # Sky/Test/KnowledgeEnvironment.test.ts: the store-derived channel mirror Sky consumes.
 *
 * @module Test/KnowledgeEnvironment
 *
 * ## Contract
 *
 * - The knowledge-extraction test lives in the consuming package (Sky):
 *   - `SkyChannelCount` equals the number of `SkyChannels` rows;
 *   - every `Name` starts with `sky://`, is unique and the list is sorted;
 *   - every `EmittedFrom` path resolves to a real file under the Land root
 *     (the provenance of the mirror);
 *   - every row carries a boolean `ListenedFromSky` and an `EmittedFrom` array.
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - Reads the generated TypeScript module and checks the filesystem; it does
 *   not read the store.
 */

import { existsSync } from "node:fs";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
	SkyChannelCount,
	SkyChannels,
} from "../Source/Function/Generated/SkyChannels.js";

/** The Land root (`Element/Sky/Test` -> `../../..`). */
const LandRoot = fileURLToPath(new URL("../../..", import.meta.url));

describe("knowledge extraction environment (Sky)", () => {
	it("channel mirror count matches its rows", () => {
		expect(SkyChannels.length).toBe(SkyChannelCount);

		expect(SkyChannels.length).toBeGreaterThan(50);
	});

	it("channel names are sky://, unique and sorted", () => {
		const Names = SkyChannels.map((Each) => Each.Name);

		expect(new Set(Names).size).toBe(Names.length);

		expect(Names).toEqual([...Names].sort());

		for (const Each of SkyChannels) {
			expect(Each.Name.startsWith("sky://")).toBe(true);

			expect(Array.isArray(Each.EmittedFrom)).toBe(true);

			expect(typeof Each.ListenedFromSky).toBe("boolean");
		}
	});

	it("every emitter path resolves under the Land root", () => {
		for (const Each of SkyChannels) {
			for (const File of Each.EmittedFrom) {
				expect(
					existsSync(`${LandRoot}/${File}`),

					`${Each.Name} emitter ${File} exists`,
				).toBe(true);
			}
		}
	});
});
