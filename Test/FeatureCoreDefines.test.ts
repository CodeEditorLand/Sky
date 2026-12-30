/**
 * # Sky/Test/FeatureCoreDefines.test.ts: Sky defines re-exports the Common capability API.
 *
 * @module Test/FeatureCoreDefines
 *
 * ## Contract
 *
 * - `Source/Generated/FeatureCore/Defines.ts` re-exports
 *   `@codeeditorland/common/Generated/FeatureCore/Runtime.js` and defines no
 *   second capability table.
 * - The capability bindings reachable through `Defines` are the same objects as
 *   the compact `Capability.js` module re-exported by `Runtime.js`.
 *
 * ## Limits
 *
 * - Static layout/identity assertions; FeatureCore generation is owned by
 *   Maintain and covered by the Maintain FeatureCore tests.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import * as Capability from "@codeeditorland/common/Generated/FeatureCore/Capability.js";

import * as Defines from "../Source/Generated/FeatureCore/Defines.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "..", "..", "..");

describe("Sky FeatureCore defines projection", () => {
	it("re-exports the Common runtime API without a second capability table", () => {
		const Source = fs.readFileSync(
			path.join(
				LandRoot,

				"Element",

				"Sky",

				"Source",

				"Generated",

				"FeatureCore",

				"Defines.ts",
			),

			"utf8",
		);

		expect(Source).toContain(
			'export * from "@codeeditorland/common/Generated/FeatureCore/Runtime.js";',
		);

		expect(Source).not.toContain("CapabilityDefault");

		expect(Source).not.toContain("CapabilityName");
	});

	it("exposes the same capability bindings as the compact module", () => {
		expect(Defines.CapabilityName).toBe(Capability.CapabilityName);

		expect(Defines.CapabilityNames).toBe(Capability.CapabilityNames);

		expect(Defines.CapabilityDomain).toBe(Capability.CapabilityDomain);

		expect(Defines.CapabilityDefault).toBe(Capability.CapabilityDefault);

		expect(Defines.CapabilityValues).toBe(Capability.CapabilityValues);

		expect(Defines.IsCapabilityName).toBe(Capability.IsCapabilityName);

		expect(Defines.CapabilityDefaultOf).toBe(
			Capability.CapabilityDefaultOf,
		);

		expect(Defines.CapabilityValuesOf).toBe(Capability.CapabilityValuesOf);

		expect(Defines.CapabilityAccepts).toBe(Capability.CapabilityAccepts);
	});
});
