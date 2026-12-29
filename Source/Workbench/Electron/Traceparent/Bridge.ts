/**
 * # Sky/Source/Workbench/Electron/Traceparent/Bridge.ts: thin router over the W3C traceparent bridge leaves.
 *
 * @module TraceparentBridge
 *
 * ## Contract
 *
 * - `Parse(Header) -> TraceContext | undefined` (from
 *   `Bridge/Function/Parse.ts`): accepts only four `-`-separated parts with
 *   version `"00"`, a 32-hex-character trace ID and a 16-hex-character span
 *   ID; `Sampled` is `Flags === "01"`.
 * - `ConsumeFromPayload(Payload) -> Payload | undefined` (from
 *   `Bridge/Function/ConsumeFromPayload.ts`): in dev, returns a shallow copy
 *   with `_traceparent` removed and registers the parsed context when the
 *   header parses; outside dev returns `Payload` unchanged.
 * - `Current() -> TraceContext | undefined` (from `Bridge/Function/Current.ts`)
 *   reads and `Clear() -> void` (from `Bridge/Function/Clear.ts`) resets the
 *   registered context; both no-op outside dev.
 * - `Build() -> string` (from `Bridge/Function/Build.ts`): returns
 *   `<version>-<trace>-<span>-01`, reusing `CurrentContext.TraceID` or a
 *   random 16-byte trace ID, with a fresh random 8-byte span ID; returns `""`
 *   outside dev.
 * - Default export is `{ Build, Clear, ConsumeFromPayload, Current, Parse }`.
 * - `MUST` keep the field names `TraceID`, `ParentSpanID`, `Sampled` in step with `Common/Configuration/Source/Telemetry/Traceparent` (Rust), which the header round-trips through.
 *
 * ## Limits
 *
 * - `Parse` is not gated on `import.meta.env.DEV`; only `ConsumeFromPayload`, `Current`, `Clear` and `Build` are.
 * - Does not clear the registered context automatically: `ConsumeFromPayload` overwrites it and `Clear` is the only reset.
 * - `ConsumeFromPayload` returns a copy even when no `_traceparent` key is present, so object identity is not preserved in dev.
 * - `Build` always emits flags `01`, regardless of the parent's `Sampled` value.
 * - `InstallSkyBridge` consumes `_traceparent` from every incoming `sky://` event payload through `ConsumeFromPayload` (dev only), so the registered context follows Mountain→Sky crossings.
 * - Outgoing injection is intentionally NOT wired: no current Mountain/Wind transport accepts trace-context metadata, so injecting a header into RPC args would either be dropped or risk strict positional deserialization. Exact blockers:
 *   - Tauri: Mountain's `MountainIPCInvoke` command is `(app_handle, method, params, correlation_id: Option<String>)` (`Element/Mountain/Configuration/Source/Binary/IPC/Message/InvokeCommand.rs`), forwarded through `DispatchRendererMethod::Fn` without a metadata parameter (`Element/Mountain/Configuration/Source/Transport/RendererAdapter/Operations/DispatchRendererMethod.rs`); a sibling `traceparent` on the invoke payload is ignored before reaching any handler.
 *   - gRPC: Wind's `gRPCCallOptions` carries only `CorrelationID` + cancellation (`Element/Wind/Source/Service/gRPCChannelClient/Contract/Channel/gRPCCallOptions.ts`) and `gRPCRequestOptions` only `Signal`/`TimeoutMs` (`.../Contract/Transport/gRPCRequestOptions.ts`); both transports build headers internally with only `x-vine-auth-token` (`.../Transport/CreateConnectWebTransport.ts`, `.../Transport/CreateNativeH2Transport.ts`), so there is no per-call metadata channel.
 *   - Enabling outgoing propagation needs either a Mountain Rust `InvokeCommand`/dispatcher `traceparent` parameter or a Wind transport metadata option plus a Vine server-side reader. Until then `Build` has no consumer and no RPC `params` are mutated.
 */

import Build from "./Bridge/Function/Build.js";

import Clear from "./Bridge/Function/Clear.js";

import ConsumeFromPayload from "./Bridge/Function/ConsumeFromPayload.js";

import Current from "./Bridge/Function/Current.js";

import Parse from "./Bridge/Function/Parse.js";

export { Build, Clear, ConsumeFromPayload, Current, Parse };

export type { default as TraceContext } from "./Bridge/Type/TraceContext.js";

/** Default export: the bridge's five functions in one object. */
export default { Build, Clear, ConsumeFromPayload, Current, Parse };
