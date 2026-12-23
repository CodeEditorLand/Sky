/**
 * # Sky/Test/FakeBridge.ts: in-memory bridge, DOM and Tauri fakes for Sky bridge installer tests.
 *
 * @module Test/FakeBridge
 *
 * ## Contract
 *
 * - `CreateFakeBridge()` returns a `Register`/`Emit` pair: every `Register`
 *   call records the channel in `Order` and stores the handler in `Channels`;
 *   `Emit(Channel, Payload)` invokes the registered handler (throwing when no
 *   handler owns the channel so a missing registration fails loudly).
 * - `InstallFakeDom()` installs a fake `document` and `window` on `globalThis`
 *   that record every `dispatchEvent` and route `CustomEvent` detail to the
 *   listeners registered for its type; `Once` listeners are removed after
 *   their first delivery. It also installs a `CustomEvent` fallback when the
 *   runtime lacks one.
 * - `InstallFakeTauri(Responder?)` installs `window.__TAURI_INTERNALS__.invoke`
 *   as a recording fake; `Calls` holds `{ Command, Args }` for every call and
 *   `Responder` supplies the reply. This covers both `Polyfill/Tauri.ts`
 *   (which reads the accessor at call time) and `@tauri-apps/api/core`
 *   (which calls `window.__TAURI_INTERNALS__.invoke`).
 * - `InstallFakeServices(Bag)` writes `__CEL_SERVICES__` on `globalThis` and
 *   on the fake `window` (or deletes it for `null`), matching both service
 *   readers used by the bridge installers.
 * - `CreateFakeURI()` builds URI-shaped objects with `toString`/`toJSON`/
 *   `with` plus `from`/`parse`/`file`/`revive` factories.
 * - `FakeEmitter` is a minimal `Emitter` with `event`/`fire`/`dispose`.
 * - `Flush(Turns?)` drains pending microtasks between handler invocation and
 *   assertions.
 *
 * ## Limits
 *
 * - Fakes cover only the surfaces the bridge installers touch; they do not
 *   emulate Monaco, the workbench DI container or Tauri's IPC transport.
 * - The fake DOM is a plain event-target stand-in: no bubbling, capture or
 *   `preventDefault` semantics.
 */

import { vi } from "vitest";

/** One dispatched DOM event recorded by the fake target. */
export type FakeDispatchedEvent = {
	Detail: unknown;

	Target: "document" | "window";

	Type: string;
};

/** Minimal event-target stand-in with listener bookkeeping. */
export type FakeEventTarget = {
	addEventListener: (
		Type: string,

		Handler: (Event: any) => void,

		Options?: { once?: boolean } | boolean,
	) => void;

	removeEventListener: (Type: string, Handler: (Event: any) => void) => void;

	dispatchEvent: (Event: any) => boolean;

	/** Test-side helper: dispatch a `CustomEvent` of `Type` with `Detail`. */
	Dispatch: (Type: string, Detail?: unknown) => void;

	Listeners: Map<
		string,
		Array<{ Handler: (Event: any) => void; Once: boolean }>
	>;
};

/** Fake bridge capture returned by `CreateFakeBridge`. */
export interface FakeBridge {
	Channels: Map<string, (Payload: any) => unknown>;

	Order: string[];

	Register: (
		Channel: string,

		Handler: (Payload: any) => unknown,
	) => Promise<void>;

	Emit: (Channel: string, Payload?: unknown) => Promise<void>;
}

/** Build a fake event target recording dispatches into `Dispatched`. */
const CreateEventTarget = (
	Target: "document" | "window",

	Dispatched: FakeDispatchedEvent[],
): FakeEventTarget => {
	const Listeners: FakeEventTarget["Listeners"] = new Map();

	const addEventListener = (
		Type: string,

		Handler: (Event: any) => void,

		Options?: { once?: boolean } | boolean,
	): void => {
		if (typeof Handler !== "function") return;

		const Once =
			typeof Options === "object" && Options !== null
				? Options.once === true
				: false;

		const Entries = Listeners.get(Type) ?? [];

		Entries.push({ Handler, Once });

		Listeners.set(Type, Entries);
	};

	const removeEventListener = (
		Type: string,

		Handler: (Event: any) => void,
	): void => {
		const Entries = Listeners.get(Type);

		if (!Entries) return;

		Listeners.set(
			Type,

			Entries.filter((Entry) => Entry.Handler !== Handler),
		);
	};

	const Deliver = (Event: any): void => {
		const Type = String(Event?.type ?? "");

		Dispatched.push({ Detail: Event?.detail, Target, Type });

		const Entries = [...(Listeners.get(Type) ?? [])];

		for (const Entry of Entries) {
			if (Entry.Once) removeEventListener(Type, Entry.Handler);

			try {
				Entry.Handler(Event);
			} catch {
				/* DOM listeners in the bridge swallow their own errors */
			}
		}
	};

	const dispatchEvent = (Event: any): boolean => {
		Deliver(Event);

		return true;
	};

	const Dispatch = (Type: string, Detail?: unknown): void => {
		const Ctor = (globalThis as any).CustomEvent;

		const Event =
			typeof Ctor === "function"
				? new Ctor(Type, { detail: Detail })
				: { detail: Detail, type: Type };

		Deliver(Event);
	};

	return {
		Dispatch,

		Listeners,

		addEventListener,

		dispatchEvent,

		removeEventListener,
	};
};

/** Install fake `document`/`window` event targets on `globalThis`. */
export const InstallFakeDom = (): {
	Dispatched: FakeDispatchedEvent[];

	Document: FakeEventTarget;

	Window: FakeEventTarget;
} => {
	if (typeof (globalThis as any).CustomEvent !== "function") {
		(globalThis as any).CustomEvent = class CustomEvent {
			type: string;

			detail: unknown;

			constructor(Type: string, Init?: { detail?: unknown }) {
				this.type = Type;

				this.detail = Init?.detail;
			}
		};
	}

	const Dispatched: FakeDispatchedEvent[] = [];

	const Document = CreateEventTarget("document", Dispatched);

	const Window = CreateEventTarget("window", Dispatched);

	(globalThis as any).document = Document;

	(globalThis as any).window = Window;

	return { Dispatched, Document, Window };
};

/** Build a fake bridge whose `Register` captures handlers per channel. */
export const CreateFakeBridge = (): FakeBridge => {
	const Channels = new Map<string, (Payload: any) => unknown>();

	const Order: string[] = [];

	const Register = async (
		Channel: string,

		Handler: (Payload: any) => unknown,
	): Promise<void> => {
		Order.push(Channel);

		Channels.set(Channel, Handler);
	};

	const Emit = async (Channel: string, Payload?: unknown): Promise<void> => {
		const Handler = Channels.get(Channel);

		if (!Handler) throw new Error(`No handler registered for ${Channel}`);

		await Handler(Payload);
	};

	return { Channels, Emit, Order, Register };
};

/** One recorded Tauri invoke call. */
export type FakeTauriCall = { Args: any; Command: string };

/** Install `window.__TAURI_INTERNALS__.invoke` as a recording fake. */
export const InstallFakeTauri = (
	Responder?: (Command: string, Args: any) => unknown,
): {
	Calls: FakeTauriCall[];

	Invoke: ReturnType<typeof vi.fn>;
} => {
	const Calls: FakeTauriCall[] = [];

	const Invoke = vi.fn(async (Command: string, Args?: any) => {
		Calls.push({ Args, Command });

		return Responder ? await Responder(Command, Args) : undefined;
	});

	(globalThis as any).window.__TAURI_INTERNALS__ = { invoke: Invoke };

	return { Calls, Invoke };
};

/** Write (or clear) the `__CEL_SERVICES__` bag on both global and window. */
export const InstallFakeServices = (
	Services: Record<string, unknown> | null,
): void => {
	const Global = globalThis as any;

	if (Services === null) {
		delete Global.__CEL_SERVICES__;

		if (Global.window) delete Global.window.__CEL_SERVICES__;

		return;
	}

	Global.__CEL_SERVICES__ = Services;

	if (Global.window) Global.window.__CEL_SERVICES__ = Services;
};

/** Minimal workbench `Emitter` replacement. */
export class FakeEmitter {
	Listeners: Array<(Event: any) => void> = [];

	event = (Listener: (Event: any) => void) => {
		this.Listeners.push(Listener);

		return {
			dispose: () => {
				this.Listeners = this.Listeners.filter(
					(Each) => Each !== Listener,
				);
			},
		};
	};

	fire = (Event?: any): void => {
		for (const Listener of [...this.Listeners]) Listener(Event);
	};

	dispose = vi.fn();
}

/** Build URI-shaped objects with the workbench `URI` methods the bridge calls. */
export const CreateFakeURI = () => {
	const Build = (Components: any): any => {
		const Scheme = Components?.scheme ?? "file";

		const Authority = Components?.authority ?? "";

		const Path = Components?.path ?? "";

		const Query = Components?.query ?? "";

		const Fragment = Components?.fragment ?? "";

		return {
			authority: Authority,

			fragment: Fragment,

			fsPath: Path,

			path: Path,

			query: Query,

			scheme: Scheme,

			toJSON: () => ({
				authority: Authority,
				fragment: Fragment,
				path: Path,
				query: Query,
				scheme: Scheme,
			}),

			toString: () =>
				`${Scheme}://${Authority}${Path}${Query ? `?${Query}` : ""}${
					Fragment ? `#${Fragment}` : ""
				}`,

			with: (Change: any) => Build({ ...Components, ...Change }),
		};
	};

	return {
		file: (Path: string) =>
			Build({
				path: Path.startsWith("/") ? Path : `/${Path}`,
				scheme: "file",
			}),

		from: (Components: any) => Build(Components ?? {}),

		parse: (Text: string) => {
			const Match = /^([a-zA-Z][\w+.-]*):(?:\/\/([^/]*))?(.*)$/.exec(
				Text,
			);

			return Build({
				authority: Match?.[2] ?? "",

				path: Match?.[3] ?? Text,

				scheme: Match?.[1] ?? "file",
			});
		},

		revive: (Value: any) => Build(Value ?? {}),
	};
};

/** Drain pending microtasks so fire-and-forget bridge calls settle. */
export const Flush = async (Turns = 4): Promise<void> => {
	for (let Index = 0; Index < Turns; Index += 1) {
		await Promise.resolve();
	}
};
