/**
 * # Sky/Source/Function/Sky/Bridge/StockEffect.ts: one decision for yielding a Sky UI effect to the stock renderer.
 *
 * @module Bridge/StockEffect
 *
 * ## Contract
 *
 * - `IsExtHostEffect(Raw)` resolves typed provenance with `ResolveOrigin`: a
 *   stamped `extHost` frame and the legacy wrapped `{ RequestIdentifier,
 *   Payload }` / bare `preserveFocus` shapes are ext-host effects; every other
 *   origin is a Sky-owned effect.
 * - `IsStampedExtHostEffect(Raw)` is true only for a stamped `extHost` frame;
 *   it is used where an unstamped legacy round trip keeps executing.
 * - `ShouldYieldToStockRenderer(Raw, NativeExtensionHostOwns)` is true only
 *   when the generated family guard says the stock renderer owns ext-host
 *   effects in this mode AND the frame is a stamped `extHost` effect. The
 *   caller drops the frame without fabricating a `ResolveUIRequest` result:
 *   the stock renderer owns the real user/stock result and settles the
 *   request. An unstamped legacy frame keeps executing in Sky (historical
 *   fallback) so Mountain-origin relays that predate the stamp still answer
 *   with the real result.
 * - `MUST` keep this decision in one module so every Sky UI installer yields
 *   on the same generated guard and typed origin instead of re-implementing
 *   shape sniffing.
 *
 * ## Limits
 *
 * - Origin is a cooperative stamp; an unstamped legacy frame uses the shape
 *   fallback in `Common/TypeScript/Function/Origin.ts`.
 */

import {
	Origin,
	ResolveOrigin,
} from "@codeeditorland/common/Target/Function/Origin.js";

/** Whether `Raw` resolves to an extension-host effect. */
export const IsExtHostEffect = (Raw: unknown): boolean =>
	ResolveOrigin(Raw).Origin === Origin.ExtHost;

/** Whether `Raw` is a stamped extension-host effect (legacy unstamped frames return false). */
export const IsStampedExtHostEffect = (Raw: unknown): boolean => {

	const Resolved = ResolveOrigin(Raw);

	return (
		Resolved.Provenance === "stamped" && Resolved.Origin === Origin.ExtHost
	);
};

/** Whether Sky yields `Raw` to the stock renderer under the generated ownership guard. */
export const ShouldYieldToStockRenderer = (
	Raw: unknown,

	NativeExtensionHostOwns: boolean,
): boolean => NativeExtensionHostOwns && IsStampedExtHostEffect(Raw);
