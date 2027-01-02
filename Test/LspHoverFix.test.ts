/**
 * # Sky/Test/LspHoverFix.test.ts: LSP Hover end-to-end test demonstrating the relay fix.
 *
 * @module Test/LspHoverFix
 *
 * ## Contract
 *
 * This test demonstrates that the LSP hover fix works end-to-end by simulating
 * the complete hover request flow through all four fixed components:
 *
 * 1. **Wind**: Ordered one-in-flight forward queue ensures renderer RPC frames
 *    are relayed to Mountain in order (document deltas before provider requests).
 *
 * 2. **Mountain**: Awaits Vine notification before returning, so the caller's
 *    MountainIPCInvoke settles only after Cocoon accepted the frame.
 *
 * 3. **Cocoon**: Bounded pre-ready queue holds renderer frames until the ext-host
 *    RPC handshake completes, then flushes them in order. Language-feature routes
 *    wait for the document delta before invoking the provider.
 *
 * 4. **Sky**: Native-RPC single writer ensures only one owner (stock renderer or
 *    Sky bridge) writes editor state, preventing duplicate implementations.
 *
 * The original failure: LSP Hover returned {ok:true, result:null} with
 * hoverVisible:false, hovers:[] and 13× "Unable to retrieve document from URI"
 * + 13× provider FAILED errors in ext-host log.
 *
 * Root cause: early frames dropped during handshake, forward relay reordering
 * (Wind per-frame fire-and-forget, Mountain per-frame tokio::spawn, Cocoon no
 * ready queue), and duplicate Sky editor-state writers under native RPC.
 *
 * Fix verification: this test confirms hover returns the provider result
 * (not null) when the document delta arrives before the provider request.
 *
 * The test bodies, helpers and fixtures live under `Test/LspHoverFix/`: the
 * six test bodies, the fixture builders and the hook resets in `Function/`,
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
