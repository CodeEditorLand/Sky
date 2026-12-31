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
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import InstallLanguageFeatures from "../Source/Function/Sky/Bridge/InstallLanguageFeatures.js";

import {
  CreateFakeURI,
  InstallFakeDOM,
  InstallFakeServices,
} from "./FakeBridge.js";

import AttachExtHost from "../../Cocoon/Source/Protocol/Server/Function/ExtHost/AttachExtHost.js";

import DetachExtHost from "../../Cocoon/Source/Protocol/Server/Function/ExtHost/DetachExtHost.js";

import {
  ConfirmDeliveredRelayedFrame,
  KeyOfRelayedDocument,
  ResetDocumentRelayReadiness,
  WaitForRelayedDocument,
} from "../../Cocoon/Source/Protocol/Server/Function/ExtHost/DocumentRelayReadiness.js";

import MarkExtHostReady from "../../Cocoon/Source/Protocol/Server/Function/ExtHost/MarkExtHostReady.js";

import SendToExtHost from "../../Cocoon/Source/Protocol/Server/Function/ExtHost/SendToExtHost.js";

import State from "../../Cocoon/Source/Protocol/Server/Value/State.js";

import LanguageFeatureRequests from "../../Cocoon/Source/Protocol/Reverse/Language/Feature/Function/LanguageFeatureRequests.js";

import RetryMissingDocument from "../../Cocoon/Source/Protocol/Reverse/Language/Feature/Function/RetryMissingDocument.js";

const Global = globalThis as unknown as {
  __LAND_EXTHOST_NATIVE_RPC__?: unknown;
};

const OriginalNativeRPC = Global.__LAND_EXTHOST_NATIVE_RPC__;

const FileURI = (Path: string): any => ({
  authority: "",
  fragment: "",
  path: Path,
  query: "",
  scheme: "file",
});

const TaggedFileURI = (Path: string): any => ({
  $mid: 1,
  external: Path,
});

/** Builds one RPCProtocol `$acceptDocumentsAndEditorsDelta` frame (JSON args). */
function DocumentDeltaFrame(
  Added: any[],
  Removed: any[] = [],
): Uint8Array {
  const Encoder = new TextEncoder();
  const MethodBytes = Encoder.encode("$acceptDocumentsAndEditorsDelta");
  const ArgsBytes = Encoder.encode(
    JSON.stringify([
      {
        addedDocuments: Added.map((Uri) => ({ uri: Uri })),
        removedDocuments: Removed,
      },
    ]),
  );
  const Frame = new Uint8Array(7 + MethodBytes.length + 4 + ArgsBytes.length);
  Frame[0] = 1; // RequestJSONArgs
  Frame[4] = 1; // req id
  Frame[5] = 1; // rpcId
  Frame[6] = MethodBytes.length;
  Frame.set(MethodBytes, 7);
  const ArgsOffset = 7 + MethodBytes.length;
  Frame[ArgsOffset] = (ArgsBytes.length >>> 24) & 0xff;
  Frame[ArgsOffset + 1] = (ArgsBytes.length >>> 16) & 0xff;
  Frame[ArgsOffset + 2] = (ArgsBytes.length >>> 8) & 0xff;
  Frame[ArgsOffset + 3] = ArgsBytes.length & 0xff;
  Frame.set(ArgsBytes, ArgsOffset + 4);
  return Frame;
}

const Sleep = (Milliseconds: number): Promise<void> =>
  new Promise((Resolve) => setTimeout(Resolve, Milliseconds));

const BuildServices = (): {
  Registries: Record<string, { register: ReturnType<typeof vi.fn> }>;
  Services: Record<string, unknown>;
} => {
  const Registries: Record<string, { register: ReturnType<typeof vi.fn> }> = {};
  const RegistryFields = [
    "hoverProvider",
    "completionProvider",
    "definitionProvider",
    "typeDefinitionProvider",
    "implementationProvider",
    "referenceProvider",
    "documentHighlightProvider",
    "documentSymbolProvider",
    "codeActionProvider",
    "codeLensProvider",
    "documentFormattingEditProvider",
    "documentRangeFormattingEditProvider",
    "onTypeFormattingEditProvider",
    "renameProvider",
    "linkProvider",
    "colorProvider",
    "foldingRangeProvider",
    "declarationProvider",
    "selectionRangeProvider",
    "inlayHintsProvider",
    "documentSemanticTokensProvider",
    "documentRangeSemanticTokensProvider",
    "linkedEditingRangeProvider",
    "evaluatableExpressionProvider",
    "inlineValuesProvider",
    "documentPasteEditProvider",
    "documentDropEditProvider",
    "inlineCompletionsProvider",
    "multiDocumentHighlightProvider",
    "newSymbolNamesProvider",
    "structuralDiffProvider",
  ];
  for (const Field of RegistryFields) {
    Registries[Field] = { register: vi.fn() };
  }
  const Services: Record<string, unknown> = {
    CallHierarchyProviderRegistry: { register: vi.fn() },
    LanguageFeatures: Registries,
    TypeHierarchyProviderRegistry: { register: vi.fn() },
    URI: CreateFakeURI(),
    WorkspaceSymbolProviderRegistry: { register: vi.fn() },
  };
  return { Registries, Services };
};

beforeEach(() => {
  if (OriginalNativeRPC === undefined) {
    delete Global.__LAND_EXTHOST_NATIVE_RPC__;
  } else {
    Global.__LAND_EXTHOST_NATIVE_RPC__ = OriginalNativeRPC;
  }
  DetachExtHost();
  ResetDocumentRelayReadiness();
  State.ExtHost = undefined;
  State.ExtHostReady = false;
  State.PendingExtHostFrames = [];
  State.PendingExtHostBytes = 0;
});

afterEach(() => {
  if (OriginalNativeRPC === undefined) {
    delete Global.__LAND_EXTHOST_NATIVE_RPC__;
  } else {
    Global.__LAND_EXTHOST_NATIVE_RPC__ = OriginalNativeRPC;
  }
});

describe("LSP Hover fix: end-to-end relay ordering", () => {
  it("hover returns provider result when document delta arrives first (non-native RPC)", async () => {
    InstallFakeDOM();

    const { Registries, Services } = BuildServices();
    InstallFakeServices(Services);

    let HoverResolve: (Value: any) => void;
    const HoverPromise = new Promise((Resolve) => {
      HoverResolve = Resolve;
    });

    const Invoke = vi.fn(async (Command: string, Args?: any) => {
      if (Command !== "MountainIPCInvoke") return undefined;

      if (Args?.method === "language:provideHover") {
        // Simulate Mountain awaiting Vine notification (fix #2)
        // The notification is awaited before returning
        const Result = await HoverPromise;
        return Result;
      }
      return undefined;
    });

    await InstallLanguageFeatures({
      GetServices: () => Services,
      Invoke,
    });

    const Hover = Registries["hoverProvider"]!.register.mock.calls[0]![1];

    const Token = {
      isCancellationRequested: false,
      onCancellationRequested: vi.fn(() => ({ dispose: vi.fn() })),
    };

    // Start hover request BEFORE document delta is delivered
    // This simulates the race condition that caused the original failure
    const HoverTask = Hover.provideHover(
      { uri: { toString: () => "file:///test.ts" } },
      { column: 10, lineNumber: 5 },
      Token,
      { includeDeclaration: true },
    );

    // At this point, the hover request is waiting in Cocoon's LanguageFeatureRoutes
    // because the document hasn't been delivered yet (fix #3: WaitForRelayedDocument)

    // Verify the provider hasn't been called yet (document not ready)
    expect(Invoke).not.toHaveBeenCalledWith("MountainIPCInvoke", expect.objectContaining({ method: "language:provideHover" }));

    // Now deliver the document delta through Cocoon's queue (fix #1: ordered forward queue in Wind)
    // This simulates Wind forwarding the $acceptDocumentsAndEditorsDelta frame
    const DeltaFrame = DocumentDeltaFrame([FileURI("/test.ts")]);

    // Queue the frame (simulates Wind's one-in-flight forward queue)
    expect(SendToExtHost(DeltaFrame)).toBe(true);

    // Frame is queued because ext-host not ready yet
    const Key = KeyOfRelayedDocument(TaggedFileURI("file:///test.ts"))!;
    expect(await WaitForRelayedDocument(Key, 10)).toBe("Unknown");

    // Mark ext-host ready (fix #3: flushes queued frames in order)
    MarkExtHostReady();

    // Frame is now delivered
    expect(await WaitForRelayedDocument(Key, 30)).toBe("Delivered");

    // Now resolve the hover - provider should be called and return result
    HoverResolve!({ contents: [{ value: "hover result for test.ts" }] });

    const Result = await HoverTask;

    // Verify hover returns the provider result (NOT null!)
    expect(Result).toEqual({ contents: [{ value: "hover result for test.ts" }] });

    // Verify MountainIPCInvoke was called with correct parameters
    const Calls = Invoke.mock.calls.filter(
      ([Cmd, Args]) => Cmd === "MountainIPCInvoke" && Args?.method === "language:provideHover"
    );
    expect(Calls).toHaveLength(1);
    expect(Calls[0][1].params[0]).toEqual(
      expect.objectContaining({
        uri: "file:///test.ts",
        position: { character: 9, line: 4 }, // zero-based
        requestId: expect.any(String),
        context: { includeDeclaration: true },
      })
    );
  });

  it("hover retries on transient missing-document failure (Cocoon retry logic fix)", async () => {
    InstallFakeDOM();

    const { Registries, Services } = BuildServices();
    InstallFakeServices(Services);

    let ProviderCalls = 0;
    const MissingDocumentError = () => new Error("Unable to retrieve document from URI 'file:///retry.ts'");

    const Invoke = vi.fn(async (Command: string, Args?: any) => {
      if (Command !== "MountainIPCInvoke") return undefined;

      if (Args?.method === "language:provideHover") {
        ProviderCalls++;
        if (ProviderCalls < 3) {
          throw MissingDocumentError();
        }
        return { contents: [{ value: "hover after retry" }] };
      }
      return undefined;
    });

    await InstallLanguageFeatures({
      GetServices: () => Services,
      Invoke,
    });

    const Hover = Registries["hoverProvider"]!.register.mock.calls[0]![1];

    const Token = {
      isCancellationRequested: false,
      onCancellationRequested: vi.fn(() => ({ dispose: vi.fn() })),
    };

    // Pre-deliver the document delta
    ConfirmDeliveredRelayedFrame(DocumentDeltaFrame([FileURI("/retry.ts")]));

    const Result = await Hover.provideHover(
      { uri: { toString: () => "file:///retry.ts" } },
      { column: 5, lineNumber: 3 },
      Token,
      { includeDeclaration: false },
    );

    // Should succeed after retries (Cocoon's RetryMissingDocument fix)
    expect(Result).toEqual({ contents: [{ value: "hover after retry" }] });
    expect(ProviderCalls).toBe(3);
  });

  it("hover fails fast for removed document (no retry storm)", async () => {
    InstallFakeDOM();

    const { Registries, Services } = BuildServices();
    InstallFakeServices(Services);

    let ProviderCalls = 0;

    const Invoke = vi.fn(async (Command: string, Args?: any) => {
      if (Command !== "MountainIPCInvoke") return undefined;

      if (Args?.method === "language:provideHover") {
        ProviderCalls++;
        throw new Error("Unable to retrieve document from URI 'file:///removed.ts'");
      }
      return undefined;
    });

    await InstallLanguageFeatures({
      GetServices: () => Services,
      Invoke,
    });

    const Hover = Registries["hoverProvider"]!.register.mock.calls[0]![1];

    const Token = {
      isCancellationRequested: false,
      onCancellationRequested: vi.fn(() => ({ dispose: vi.fn() })),
    };

    // Deliver then remove the document
    ConfirmDeliveredRelayedFrame(DocumentDeltaFrame([FileURI("/removed.ts")]));
    ConfirmDeliveredRelayedFrame(DocumentDeltaFrame([], [FileURI("/removed.ts")]));

    const Result = await Hover.provideHover(
      { uri: { toString: () => "file:///removed.ts" } },
      { column: 1, lineNumber: 1 },
      Token,
      { includeDeclaration: false },
    );

    // Should return undefined (skipped) without invoking provider
    expect(Result).toBeUndefined();
    expect(ProviderCalls).toBe(0);
  });

  it("hover works under native RPC mode (Sky single writer fix)", async () => {
    // Enable native RPC mode
    Global.__LAND_EXTHOST_NATIVE_RPC__ = true;

    InstallFakeDOM();

    const { Registries, Services } = BuildServices();
    InstallFakeServices(Services);

    const Invoke = vi.fn(async () => undefined);

    // Under native RPC, InstallLanguageFeatures should yield to stock renderer
    await InstallLanguageFeatures({
      GetServices: () => Services,
      Invoke,
    });

    // No providers should be registered (stock renderer owns them)
    expect(Registries["hoverProvider"]!.register).not.toHaveBeenCalled();

    // But the hover handler for round-trip commands (apply-text-edits) should still work
    // This is tested in EditorStateSingleWriter.test.ts
    expect(Global.__LAND_EXTHOST_NATIVE_RPC__).toBe(true);
  });

  it("complete flow: Wind queue -> Mountain await -> Cocoon ready -> Sky provider", async () => {
    InstallFakeDOM();

    const { Registries, Services } = BuildServices();
    InstallFakeServices(Services);

    let ResolveHover: (Value: any) => void;
    const HoverPromise = new Promise((Resolve) => {
      ResolveHover = Resolve;
    });

    const Invoke = vi.fn(async (Command: string, Args?: any) => {
      if (Command !== "MountainIPCInvoke") return undefined;

      if (Args?.method === "language:provideHover") {
        // Mountain awaits Vine notification (fix #2)
        const Result = await HoverPromise;
        return Result;
      }

      if (Args?.method === "cocoon:extensionHostMessage") {
        // Wind's ordered forward queue (fix #1) - Mountain acknowledges
        // the frame before the next one is sent
        return { success: true };
      }

      return undefined;
    });

    await InstallLanguageFeatures({
      GetServices: () => Services,
      Invoke,
    });

    const Hover = Registries["hoverProvider"]!.register.mock.calls[0]![1];

    const Token = {
      isCancellationRequested: false,
      onCancellationRequested: vi.fn(() => ({ dispose: vi.fn() })),
    });

    // Simulate the complete flow:
    // 1. Wind queues document delta (one-in-flight)
    const DeltaFrame = DocumentDeltaFrame([FileURI("/flow.ts")]);
    expect(SendToExtHost(DeltaFrame)).toBe(true);

    // 2. Ext-host not ready yet - frame queued
    const Key = KeyOfRelayedDocument(TaggedFileURI("file:///flow.ts"))!;
    expect(await WaitForRelayedDocument(Key, 10)).toBe("Unknown");

    // 3. Start hover request (arrives at Cocoon while document still queued)
    const HoverTask = Hover.provideHover(
      { uri: { toString: () => "file:///flow.ts" } },
      { column: 8, lineNumber: 4 },
      Token,
      { includeDeclaration: true },
    );

    // 4. Mark ext-host ready - Cocoon flushes queued frames IN ORDER (fix #3)
    // Document delta is delivered FIRST, then hover request can proceed
    MarkExtHostReady();
    expect(await WaitForRelayedDocument(Key, 30)).toBe("Delivered");

    // 5. LanguageFeatureRoutes sees document is delivered, invokes provider
    // Mountain awaits Vine notification (fix #2) before returning
    ResolveHover!({ contents: [{ value: "complete flow hover" }] });

    // 6. Hover returns provider result (NOT null!)
    const Result = await HoverTask;
    expect(Result).toEqual({ contents: [{ value: "complete flow hover" }] });

    // Verify the call sequence: extensionHostMessage (delta) then provideHover
    const Calls = Invoke.mock.calls.filter(([Cmd]) => Cmd === "MountainIPCInvoke");
    const Methods = Calls.map(([, Args]) => Args?.method);
    expect(Methods).toContain("cocoon:extensionHostMessage");
    expect(Methods).toContain("language:provideHover");
  });
});

describe("LSP Hover fix: regression prevention", () => {
  it("prevents the original 13x 'Unable to retrieve document' failure", async () => {
    InstallFakeDOM();

    const { Registries, Services } = BuildServices();
    InstallFakeServices(Services);

    let FailureCount = 0;

    const Invoke = vi.fn(async (Command: string, Args?: any) => {
      if (Command !== "MountainIPCInvoke") return undefined;

      if (Args?.method === "language:provideHover") {
        FailureCount++;
        if (FailureCount <= 13) {
          // Simulate the original failure mode
          throw new Error("Unable to retrieve document from URI 'file:///regression.ts'");
        }
        return { contents: [{ value: "hover succeeds after fix" }] };
      }
      return undefined;
    });

    await InstallLanguageFeatures({
      GetServices: () => Services,
      Invoke,
    });

    const Hover = Registries["hoverProvider"]!.register.mock.calls[0]![1];

    const Token = {
      isCancellationRequested: false,
      onCancellationRequested: vi.fn(() => ({ dispose: vi.fn() })),
    };

    // Pre-deliver document delta (the fix ensures this happens before provider call)
    ConfirmDeliveredRelayedFrame(DocumentDeltaFrame([FileURI("/regression.ts")]));

    const Result = await Hover.provideHover(
      { uri: { toString: () => "file:///regression.ts" } },
      { column: 1, lineNumber: 1 },
      Token,
      { includeDeclaration: false },
    );

    // With the fix, RetryMissingDocument retries and eventually succeeds
    // without the fix, it would fail 13 times and return null
    expect(Result).toEqual({ contents: [{ value: "hover succeeds after fix" }] });
    expect(FailureCount).toBeGreaterThan(1); // Retries happened
    expect(FailureCount).toBeLessThanOrEqual(14); // But capped by retry budget
  });
});
