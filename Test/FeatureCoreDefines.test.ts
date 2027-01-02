/**
 * # Sky/Test/FeatureCoreDefines.test.ts: Sky defines re-exports the Common capability API.
 *
 * @module Test/FeatureCoreDefines
 *
 * ## Contract
 *
 * - The capability and profile bindings reachable through
 *   `Source/Generated/FeatureCore/Defines.ts` are the same objects as the compact
 *   `Capability.js` and `Runtime.js` modules.
 *
 * ## Limits
 *
 * - Runtime module identity only; the generated `Defines.ts` bytes and its
 *   re-export-only layout are owned by Maintain FeatureCore and its freshness
 *   gate.
 */

import * as Capability from "@codeeditorland/common/Generated/FeatureCore/Capability.js";
import * as Runtime from "@codeeditorland/common/Generated/FeatureCore/Runtime.js";
import { describe, expect, it } from "vitest";

import * as Defines from "../Source/Generated/FeatureCore/Defines.js";

describe("Sky FeatureCore defines projection", () => {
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

	it("exposes the same profile bindings as the runtime module", () => {
		expect(Defines.FeatureCoreSchema).toBe(Runtime.FeatureCoreSchema);

		expect(Defines.FeatureName).toBe(Runtime.FeatureName);

		expect(Defines.FeatureNames).toBe(Runtime.FeatureNames);

		expect(Defines.IsFeatureName).toBe(Runtime.IsFeatureName);

		expect(Defines.ProfileFlavor).toBe(Runtime.ProfileFlavor);

		expect(Defines.ProfileNames).toBe(Runtime.ProfileNames);

		expect(Defines.ProfileReactor).toBe(Runtime.ProfileReactor);

		expect(Defines.ProfileBase).toBe(Runtime.ProfileBase);

		expect(Defines.ProfileKind).toBe(Runtime.ProfileKind);

		expect(Defines.ProfileBuild).toBe(Runtime.ProfileBuild);

		expect(Defines.ProfileCapabilities).toBe(Runtime.ProfileCapabilities);

		expect(Defines.ProfileFeatures).toBe(Runtime.ProfileFeatures);

		expect(Defines.ProfileDefines).toBe(Runtime.ProfileDefines);

		expect(Defines.KindOf).toBe(Runtime.KindOf);

		expect(Defines.FlavorOf).toBe(Runtime.FlavorOf);

		expect(Defines.BuildOf).toBe(Runtime.BuildOf);

		expect(Defines.CapabilityValue).toBe(Runtime.CapabilityValue);

		expect(Defines.FeatureEnabled).toBe(Runtime.FeatureEnabled);
	});
});
