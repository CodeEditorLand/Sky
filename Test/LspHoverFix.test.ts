/**
 * # Sky/Test/LspHoverFix.test.ts: combined Sky-provider and Cocoon hover route end-to-end test.
 *
 * @module Test/LspHoverFix
 *
 * ## Contract
 *
 * This test demonstrates the combined hover flow across the Sky legacy
 * provider and Cocoon's real language-feature route/relay/retry owners. The
 * unit-level matrices stay in their owning suites:
 *
 * 1. **Sky** (`LanguageFeatures.test.ts` owns the provider forwarding matrix):
 *    `InstallLanguageFeatures` registers wildcard providers and forwards
 *    `language:provideHover` with a zero-based position, URI text, hover
 *    context and requestId; a cancelled token sends `language:cancelRequest`.
 *
 * 2. **Mountain IPC boundary** (simulated in
 *    `LspHoverFix/Function/CreateHoverInvoke.ts`): `language:provideHover` is
 *    translated to the one-based reverse payload and run through the real
 *    Cocoon `LanguageFeatureRequests` `$provideHover` route; renderer
 *    `cocoon:extensionHostMessage` frames are decoded by Cocoon's
 *    `DecodeExtensionHostMessage` and written by `SendToExtHost`. The
 *    Wind/Mountain transport itself is covered by
 *    `Element/Wind/Test/ExtensionHostPort.test.ts`.
 *
 * 3. **Cocoon** (`LanguageFeatureMissingDocumentRetry.test.ts` owns the
 *    route/retry unit matrix): the `$provideHover` route waits for
 *    `DocumentRelayReadiness`, retries transient `Unable to retrieve document
 *    from URI` failures through `RetryMissingDocument` within the
 *    `Document.MissingRetry` policy (400 ms budget / 80 ms delay), and skips a
 *    removed document. Tests attach a fake `ExtHostSink` via `AttachExtHost`
 *    before `MarkExtHostReady` so pre-ready document deltas are queued and
 *    flushed in order.
 *
 * 4. **Sky native-RPC negative control**: under `__LAND_EXTHOST_NATIVE_RPC__`
 *    the installer registers no wildcard providers; the stock renderer is the
 *    single writer (`EditorStateSingleWriter.test.ts` owns the raw-relay
 *    ownership check).
 *
 * The original failure: LSP Hover returned {ok:true, result:null} with
 * hoverVisible:false, hovers:[] and 13× "Unable to retrieve document from URI"
 * + 13× provider FAILED errors in ext-host log.
 *
 * Root cause: early frames dropped during handshake, forward relay reordering
 * (Wind per-frame fire-and-forget, Mountain per-frame tokio::spawn, Cocoon no
 * ready queue), and duplicate Sky editor-state writers under native RPC.
 *
 * Fix verification: hover returns the provider result when the document delta
 * is delivered before the provider call, transient missing-document failures
 * are retried within the retry budget, a removed document skips the provider,
 * and the original 13× storm is bounded to the retry cap.
 *
 * The test bodies and fixtures live under `Test/LspHoverFix/`: the six test
 * bodies plus the fake `MountainIPCInvoke`/fake-sink/builders in `Function/`,
 * and the captured native-RPC global in `Value/`; this module is the thin
 * Vitest router that registers them.
 */

import { afterEach, beforeEach, describe, it } from "vitest";

import HoverCompleteFlowTest from "./LspHoverFix/Function/HoverCompleteFlow.js";
import HoverFailFastRemovedDocumentTest from "./LspHoverFix/Function/HoverFailFastRemovedDocument.js";
import HoverNativeRPCModeTest from "./LspHoverFix/Function/HoverNativeRPCMode.js";
import HoverProviderResultTest from "./LspHoverFix/Function/HoverProviderResult.js";
import HoverRegressionPreventionTest from "./LspHoverFix/Function/HoverRegressionPrevention.js";
import HoverRetryMissingDocumentTest from "./LspHoverFix/Function/HoverRetryMissingDocument.js";
import ResetBeforeEach from "./LspHoverFix/Function/ResetBeforeEach.js";
import RestoreNativeRPC from "./LspHoverFix/Function/RestoreNativeRPC.js";

beforeEach(ResetBeforeEach);

afterEach(RestoreNativeRPC);

describe("LSP Hover fix: end-to-end relay ordering", () => {
	it(
		"hover returns provider result when document delta arrives first (non-native RPC)",

		HoverProviderResultTest,
	);

	it(
		"hover retries on transient missing-document failure (Cocoon retry logic fix)",

		HoverRetryMissingDocumentTest,
	);

	it(
		"hover fails fast for removed document (no retry storm)",

		HoverFailFastRemovedDocumentTest,
	);

	it(
		"hover works under native RPC mode (Sky single writer fix)",

		HoverNativeRPCModeTest,
	);

	it(
		"complete flow: Wind queue -> Mountain await -> Cocoon ready -> Sky provider",

		HoverCompleteFlowTest,
	);
});

describe("LSP Hover fix: regression prevention", () => {
	it(
		"prevents the original 13x 'Unable to retrieve document' failure",

		HoverRegressionPreventionTest,
	);
});
