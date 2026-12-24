/**
 * # Sky/Test/FakeBridge.ts: thin router over the in-memory bridge, DOM and Tauri fakes for Sky bridge installer tests.
 *
 * @module Test/FakeBridge
 *
 * ## Contract
 *
 * - `CreateFakeBridge()` (from `FakeBridge/Function/CreateFakeBridge.ts`)
 *   returns a `Register`/`Emit` pair: every `Register` call records the channel
 *   in `Order` and stores the handler in `Channels`; `Emit(Channel, Payload)`
 *   invokes the registered handler (throwing when no handler owns the channel
 *   so a missing registration fails loudly).
 * - `InstallFakeDom()` (from `FakeBridge/Function/InstallFakeDom.ts`) installs
 *   a fake `document` and `window` on `globalThis` that record every
 *   `dispatchEvent` and route `CustomEvent` detail to the listeners registered
 *   for its type; `Once` listeners are removed after their first delivery. It
 *   also installs a `CustomEvent` fallback when the runtime lacks one.
 * - `InstallFakeTauri(Responder?)` (from
 *   `FakeBridge/Function/InstallFakeTauri.ts`) installs
 *   `window.__TAURI_INTERNALS__.invoke` as a recording fake; `Calls` holds
 *   `{ Command, Args }` for every call and `Responder` supplies the reply.
 *   This covers both `Polyfill/Tauri/Function/TauriInvoke.ts` (which reads the
 *   accessor at call time) and `@tauri-apps/api/core` (which calls
 *   `window.__TAURI_INTERNALS__.invoke`).
 * - `InstallFakeServices(Bag)` (from
 *   `FakeBridge/Function/InstallFakeServices.ts`) writes `__CEL_SERVICES__` on
 *   `globalThis` and on the fake `window` (or deletes it for `null`), matching
 *   both service readers used by the bridge installers.
 * - `CreateFakeURI()` (from `FakeBridge/Function/CreateFakeURI.ts`) builds
 *   URI-shaped objects with `toString`/`toJSON`/`with` plus
 *   `from`/`parse`/`file`/`revive` factories.
 * - `FakeEmitter` (from `FakeBridge/Class/FakeEmitter.ts`) is a minimal
 *   `Emitter` with `event`/`fire`/`dispose`.
 * - `Flush(Turns?)` (from `FakeBridge/Function/Flush.ts`) drains pending
 *   microtasks between handler invocation and assertions.
 *
 * ## Limits
 *
 * - Fakes cover only the surfaces the bridge installers touch; they do not
 *   emulate Monaco, the workbench DI container or Tauri's IPC transport.
 * - The fake DOM is a plain event-target stand-in: no bubbling, capture or
 *   `preventDefault` semantics.
 */

export type { default as FakeDispatchedEvent } from "./FakeBridge/Type/FakeDispatchedEvent.js";

export type { default as FakeEventTarget } from "./FakeBridge/Type/FakeEventTarget.js";

export type { default as FakeTauriCall } from "./FakeBridge/Type/FakeTauriCall.js";

export type { default as FakeBridge } from "./FakeBridge/Interface/FakeBridge.js";

export { default as InstallFakeDom } from "./FakeBridge/Function/InstallFakeDom.js";

export { default as CreateFakeBridge } from "./FakeBridge/Function/CreateFakeBridge.js";

export { default as InstallFakeTauri } from "./FakeBridge/Function/InstallFakeTauri.js";

export { default as InstallFakeServices } from "./FakeBridge/Function/InstallFakeServices.js";

export { default as FakeEmitter } from "./FakeBridge/Class/FakeEmitter.js";

export { default as CreateFakeURI } from "./FakeBridge/Function/CreateFakeURI.js";

export { default as Flush } from "./FakeBridge/Function/Flush.js";
