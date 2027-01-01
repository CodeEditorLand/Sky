/**
 * # Sky/Source/Function/Sky/Bridge/StockEffect.ts: one decision for yielding a Sky UI effect to the stock renderer.
 *
 * @module Bridge/StockEffect
 *
 * ## Contract
 *
 * - `IsExtHostEffect(Raw)` and `IsStampedExtHostEffect(Raw)` are true only for a stamped `extHost` frame (`ReadOrigin(Raw) === Origin.ExtHost`); there is no shape sniffing.
 * - `ShouldYieldToStockRenderer(Raw, Policy, NativeExtensionHostOwns)` reads the generated descriptor-derived `SkyBridgeEffectPolicyRow` for the family: it yields only when the generated guard is active (`NativeExtensionHostOwns`), the policy says `YieldToStock`, and the frame is a stamped `extHost` effect.
 * - Unstamped legacy frames take the descriptor compatibility policy (`LegacyYieldsToStock` is false; `LegacyCompatibleOrigin` is Mountain-compatible), so pre-stamp Mountain-origin relays still execute in Sky and answer with the real result.
 * - `MUST` keep this decision in one module so every Sky UI installer yields on the same generated policy row and typed origin instead of re-implementing shape sniffing.
 *
 * ## Limits
 *
 * - Origin is a cooperative stamp; an unstamped legacy frame is compatible with Mountain-origin relays, never inferred from frame shape.
 */

import {
	Origin,
	ReadOrigin,
} from "@codeeditorland/common/Target/Function/Origin.js";

import type { SkyBridgeEffectPolicyRow } from "../../../Generated/Bridge/SkyBridgeAdapters/Shared.js";

/** Whether `Raw` is a stamped extension-host effect. */
export const IsExtHostEffect = (Raw: unknown): boolean =>
	ReadOrigin(Raw) === Origin.ExtHost;

/** Whether `Raw` is a stamped extension-host effect (legacy unstamped frames return false). */
export const IsStampedExtHostEffect = (Raw: unknown): boolean =>
	ReadOrigin(Raw) === Origin.ExtHost;

/** Whether Sky yields `Raw` to the stock renderer under the generated descriptor-derived effect policy. */
export const ShouldYieldToStockRenderer = (
	Raw: unknown,

	Policy: SkyBridgeEffectPolicyRow,

	NativeExtensionHostOwns: boolean,
): boolean => {
	const Stamped = ReadOrigin(Raw);

	if (Stamped === undefined) {
		return NativeExtensionHostOwns && Policy.LegacyYieldsToStock;
	}

	return (
		NativeExtensionHostOwns &&
		Policy.YieldToStock &&
		Stamped === Origin.ExtHost
	);
};
