/**
 * # Element/Sky/Source/Function/Sky/Bridge/ServiceReadiness.ts: shared readiness gate, async wait and keyed retry queue for Sky installers.
 *
 * ## Contract
 *
 * - `CreateServiceGate(<Options>) -> <Gate>`: thin adapter over `@codeeditorland/common/Target/Function/CoordinateReadiness.js` `CreateReadinessGate`. Readiness is derived from `Ready` (or the `Requires` key list) and evaluated against the live `__CEL_SERVICES__` bag at dispatch time. `WhenReady(<Apply>, <Key>?)` runs `<Apply>` immediately when the gate is ready and has no backlog; otherwise it queues the call. Queued calls run in FIFO order, except that a keyed call replaces the earlier pending call with the same key in place (latest payload wins). The queue drains on `cel:services-ready` / `cel:workbench-ready` events only; no polling timer is created unless a caller explicitly opts into the legacy `RetryMs`/`MaxRetries` fallback. One rejected call never drops the rest. A call returning `false` is retained for the next event; `void`/`true` is dropped. The pending queue is bounded (`MaxPending`, default 4096; `Overflow`, default `"DropOldest"`) and `Stats()` returns a typed snapshot of the actor counters (enqueued, coalesced, applied, retained, failed, cancelled, dropped, events, poll attempts, pending).
 * - `WaitForServices(<Options>) -> Promise<Resolved | undefined>`: thin adapter over the shared `WaitForReadiness`; checks immediately and on the ready events, resolves once `Resolve` returns a defined value, or `undefined` after `TimeoutMs`. Always removes its listeners and timers. Polling is disabled unless the caller explicitly passes `RetryMs > 0`.
 * - `CreateKeyedRetryQueue(<Options>) -> <Queue>`: latest-value queue for per-resource readiness (tree-view create options and data-provider attach). `Set(<Key>, <Value>)` retries immediately and resets the attempt budget; `Retry()` re-applies every entry and drops the ones whose `TryApply` returns `true`; `Delete(<Key>)` drops one entry; `Dispose()` clears the timer, the queue and the ready-event listeners. Keys are bounded (`MaxKeys`, default 4096; `Overflow`, default `"DropOldest"`) and `Stats()` returns the same kind of typed counters.
 * - `OnServicesReady(<Callback>, <Options>?) -> () => void`: subscribes to the ready events (`READY_EVENTS` by default, or the supplied `Events`) and returns a cleanup function. `Once` defaults to `true`.
 * - `DisposeServiceGates()`: disposes every gate created by `CreateServiceGate` and clears the active-gate registry. The bridge cleanup calls it and a one-shot `pagehide` listener calls it as a safety net, re-arming the listener for a later bridge session.
 *
 * ## Limits
 *
 * - Timers come from the injected `Clock` (`Options.Clock`, default `SystemClock`) through the shared `ScheduleTimeout`/`ScheduleInterval` owners; the default is event-only (`RetryMs: 0`, `MaxRetries: 0`). A gate whose optional fallback budget is spent keeps its ready-event listeners while work remains queued, so a later `cel:services-ready` can still drain it.
 * - The gate never interprets the services bag beyond the supplied predicate; each apply closure reads its service handles again at dispatch time.
 * - `WaitForServices` has no global registry: it resolves or times out and cleans itself up. `CreateKeyedRetryQueue` is owned by its caller and cleaned up through `Dispose`.
 */

import {
	ScheduleTimeout,
	SystemClock,
	type Clock,
	type Timer,
} from "@codeeditorland/common/Target/Function/Clock.js";

import {
	CreateReadinessGate,
	WaitForReadiness,
	type ReadinessGateStats,
} from "@codeeditorland/common/Target/Function/CoordinateReadiness.js";

import {
	CreateContainer,
	ToContainerCount,
} from "@codeeditorland/common/Target/Function/Container.js";

import type {
	Container,
	ContainerCount,
	Kind,
	NoFacets,
} from "@codeeditorland/common/Target/Function/Container.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

/** Minimal event target the readiness helpers subscribe to (`window` or `globalThis`). */
export type ReadyEventTarget = {
	addEventListener: (
		Type: string,

		Handler: () => void,

		Options?: { once?: boolean },
	) => void;

	removeEventListener: (Type: string, Handler: () => void) => void;
};

/** Event the workbench accessor dispatches after publishing `__CEL_SERVICES__`. */
export const SERVICES_READY_EVENT = "cel:services-ready";

/** Event the workbench boot dispatches after the workbench is ready. */
export const WORKBENCH_READY_EVENT = "cel:workbench-ready";

/** Default readiness events, in registration order. */
export const READY_EVENTS: readonly string[] = Object.freeze([
	SERVICES_READY_EVENT,

	WORKBENCH_READY_EVENT,
]);

/** Resolve the event target that carries the readiness events. */
const ResolveReadyTarget = (Explicit?: ReadyEventTarget | null): any => {
	if (Explicit) return Explicit;

	try {
		if (
			typeof window !== "undefined" &&
			typeof (window as any).addEventListener === "function" &&
			typeof (window as any).removeEventListener === "function"
		) {
			return window;
		}

		const Global = globalThis as any;

		if (
			typeof Global.addEventListener === "function" &&
			typeof Global.removeEventListener === "function"
		) {
			return Global;
		}
	} catch {
		/* swallow-policy: justified expected host without DOM events */
	}

	return undefined;
};

/** Return true when every named service key holds a non-nullish value. */
export const ServicesHave = (Services: unknown, ...Keys: string[]): boolean => {
	if (!Services || typeof Services !== "object") return false;

	for (const Key of Keys) {
		const Value = (Services as Record<string, unknown>)[Key];

		if (Value === undefined || Value === null) return false;
	}

	return true;
};

/** Result of one `WhenReady` apply: `false` keeps the call queued for a retry. */
export type GateApply = () => boolean | void;

/** Overflow policy once a bounded pending queue reaches its capacity. */
export type QueueOverflow = "DropOldest" | "DropNewest";

/** Options for `CreateServiceGate`. */
export interface ServiceGateOptions<T = any> {
	/** Read the live services bag at readiness-check time. */
	GetServices: () => T | null | undefined;

	/** Service keys that must all be non-nullish; ignored when `Ready` is supplied. */
	Requires?: readonly string[];

	/** Custom readiness predicate; wins over `Requires`. */
	Ready?: (Services: T | null | undefined) => boolean;

	/** Ready events to subscribe to; defaults to `READY_EVENTS`. */
	Events?: readonly string[];

	/** Optional legacy fallback poll interval in ms; default 0 (event-only). `0` disables the fallback timer. */
	RetryMs?: number;

	/** Optional legacy fallback check budget; default 0 (event-only). `0` disables the fallback timer. */
	MaxRetries?: number;

	/** Maximum pending calls before overflow; default 4096. `0` or `Infinity` disables the bound. */
	MaxPending?: number;

	/** Which call to drop at capacity; default `"DropOldest"`. */
	Overflow?: QueueOverflow;

	/** Explicit event target (tests / non-DOM hosts); defaults to `window` then `globalThis`. */
	Target?: ReadyEventTarget | null;

	/** Clock that schedules the optional legacy fallback timer; default `SystemClock`. */
	Clock?: Clock;
}

/** Handle returned by `CreateServiceGate`. */
export interface ServiceGate<T = any> {
	/** True when the gate's readiness predicate currently passes. */
	IsReady(): boolean;

	/** Read the live services bag (may be null/undefined). */
	Read(): T | null | undefined;

	/** Run `Apply` now when ready and idle, else queue it (latest wins for a repeated `Key`). */
	WhenReady(Apply: GateApply, Key?: string): void;

	/** Drain the queue now when ready. */
	Flush(): void;

	/** Drop the pending call for `Key` (e.g. a statusbar entry disposed before services arrived). */
	Cancel(Key: string): void;

	/** Drop queued work, timers and ready-event listeners. */
	Dispose(): void;

	/** Number of queued calls. */
	PendingCount(): number;

	/** Typed snapshot of the gate's queue and outcome counters (canonical ReadinessGateStats Container row). */
	Stats(): ReadinessGateStats;
}

/** Gates created by `CreateServiceGate`, disposed together on bridge cleanup. */
const ActiveGates = new Set<ServiceGate<any>>();

let PagehideArmed = false;

/** Dispose every live service gate. */
export const DisposeServiceGates = (): void => {
	for (const Gate of [...ActiveGates]) {
		try {
			Gate.Dispose();
		} catch {
			/* one failing dispose must not skip the rest */
		}
	}

	ActiveGates.clear();
};

/** Arm the one-shot `pagehide` cleanup for gates. */
const ArmPagehideCleanup = (): void => {
	if (PagehideArmed) return;

	const Target = ResolveReadyTarget();

	if (!Target || typeof Target.addEventListener !== "function") return;

	try {
		Target.addEventListener(
			"pagehide",

			() => {
				DisposeServiceGates();

				PagehideArmed = false;
			},

			{ once: true },
		);

		PagehideArmed = true;
	} catch {
		/* swallow-policy: justified expected host without pagehide */
	}
};

/**
 * Create one bounded readiness gate over `GetServices`.
 */
export const CreateServiceGate = <T = any>(
	Options: ServiceGateOptions<T>,
): ServiceGate<T> => {
	const Requires = Options.Requires ?? [];

	const Inner = CreateReadinessGate<T>({
		Clock: Options.Clock,

		Events: Options.Events ?? READY_EVENTS,

		// Event-only by default: callers must opt in to a bounded legacy fallback.
		FallbackIntervalMs: Options.RetryMs ?? 0,

		IsReady: (Services: T | null | undefined) => {
			if (Options.Ready) {
				try {
					return !!Options.Ready(Services);
				} catch {
					return false;
				}
			}

			return ServicesHave(Services, ...Requires);
		},

		MaxFallbackChecks: Options.MaxRetries ?? 0,

		MaxPending: Options.MaxPending,

		Overflow: Options.Overflow,

		Read: () => {
			try {
				return Options.GetServices();
			} catch (Failure) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					Failure instanceof Error
						? Failure.message
						: String(Failure),

					{
						FailureName:
							Failure instanceof Error
								? Failure.name
								: typeof Failure,
						Source: "ServiceReadiness.ts:CreateServiceGate.GetServices",
					},
				);

				return undefined;
			}
		},

		Target: Options.Target as any,
	});

	const Gate: ServiceGate<T> = {
		Cancel: Inner.Cancel,

		Dispose: () => {
			Inner.Dispose();

			ActiveGates.delete(Gate);
		},

		Flush: Inner.Flush,

		IsReady: Inner.IsReady,

		PendingCount: Inner.PendingCount,

		Read: Inner.Read,

		Stats: Inner.Stats,

		WhenReady: Inner.WhenReady,
	};

	ActiveGates.add(Gate);

	ArmPagehideCleanup();

	return Gate;
};

/** Options for `WaitForServices`. */
export interface WaitForServicesOptions<T = any, R = T> {
	/** Read the live services bag. */
	GetServices: () => T | null | undefined;

	/** Return the resolved value when ready, or `undefined` while not ready. */
	Resolve: (Services: T | null | undefined) => R | undefined;

	/** Total wait budget in ms; default 30000. */
	TimeoutMs?: number;

	/** Optional legacy fallback poll interval in ms; default 0 (event-only). `0` disables the fallback timer. */
	RetryMs?: number;

	/** Ready events to subscribe to; defaults to `READY_EVENTS`. */
	Events?: readonly string[];

	/** Explicit event target; defaults to `window` then `globalThis`. */
	Target?: ReadyEventTarget | null;

	/** Optional cancellation signal; aborting resolves `undefined` and releases listeners and timers. */
	Signal?: AbortSignal;

	/** Clock that schedules the wait timeout and optional fallback timer; default `SystemClock`. */
	Clock?: Clock;
}

/**
 * Resolve once the workbench services satisfy `Resolve`, or `undefined` when
 * the timeout expires.
 */
export const WaitForServices = async <T = any, R = T>(
	Options: WaitForServicesOptions<T, R>,
): Promise<R | undefined> => {
	return await WaitForReadiness<T, R>({
		Clock: Options.Clock,

		Events: Options.Events ?? READY_EVENTS,

		// Event-only by default; an explicit RetryMs keeps the legacy fallback.
		FallbackIntervalMs: Options.RetryMs ?? 0,

		Read: () => {
			try {
				return Options.GetServices();
			} catch (Failure) {
				RecordDiagnostic(
					DiagnosticEvent.BridgeServiceCallFailed,

					Failure instanceof Error
						? Failure.message
						: String(Failure),

					{
						FailureName:
							Failure instanceof Error
								? Failure.name
								: typeof Failure,
						Source: "ServiceReadiness.ts:WaitForServices.GetServices",
					},
				);

				return undefined;
			}
		},

		Resolve: Options.Resolve,

		Signal: Options.Signal,

		Target: Options.Target as any,

		TimeoutMs: Options.TimeoutMs ?? 30000,
	});
};

/** Options for `CreateKeyedRetryQueue`. */
export interface KeyedRetryQueueOptions<Value = any> {
	/** Apply one entry; return `true` when it can be dropped from the queue. */
	TryApply: (Key: string, Value: Value) => boolean;

	/** Retry interval in ms; default 250. */
	RetryMs?: number;

	/** Maximum retries after the last `Set`/`Delete`; default 40. */
	MaxRetries?: number;

	/** Maximum pending keys before overflow; default 4096. `0` or `Infinity` disables the bound. */
	MaxKeys?: number;

	/** Which key to drop at capacity; default `"DropOldest"`. */
	Overflow?: QueueOverflow;

	/** Ready events that trigger an immediate retry; defaults to `READY_EVENTS`. */
	Events?: readonly string[];

	/** Explicit event target; defaults to `window` then `globalThis`. */
	Target?: ReadyEventTarget | null;

	/** Clock that schedules the retry timer; default `SystemClock`. */
	Clock?: Clock;
}

/** Typed body of the keyed retry queue counter snapshot Container row. */
export interface KeyedRetryQueueStatsBody {
	/** Values currently waiting in the queue. */
	readonly Pending: ContainerCount;

	/** `Set` calls that stored a new key. */
	readonly Submitted: ContainerCount;

	/** `Set` calls that replaced an existing key (latest value wins). */
	readonly Replaced: ContainerCount;

	/** Retry runs whose `TryApply` returned `true` and dropped the entry. */
	readonly Applied: ContainerCount;

	/** Retry runs whose `TryApply` threw. */
	readonly Failed: ContainerCount;

	/** Entries removed through `Delete`. */
	readonly Deleted: ContainerCount;

	/** Entries evicted/refused by the bounded queue. */
	readonly Dropped: ContainerCount;

	/** Entries removed through `Clear` or `Dispose`. */
	readonly Cleared: ContainerCount;

	/** Retry sweeps run while work was pending. */
	readonly Retries: ContainerCount;
}

export interface KeyedRetryQueueStatsKind extends Kind {
	readonly Body: KeyedRetryQueueStatsBody;

	readonly Name: "KeyedRetryQueueStats";

	readonly Facets: NoFacets;
}

/** Typed counter snapshot Container row for one keyed retry queue. */
export type KeyedRetryQueueStats = Container<KeyedRetryQueueStatsKind>;

/** Handle returned by `CreateKeyedRetryQueue`. */
export interface KeyedRetryQueue<Value = any> {
	/** Store/replace one value and retry immediately, resetting the attempt budget. */
	Set(Key: string, Value: Value): void;

	/** Drop one pending value. */
	Delete(Key: string): void;

	/** Re-apply every pending value, dropping the ones that succeed. */
	Retry(): void;

	/** Drop every pending value, the timer and the ready-event listeners. */
	Clear(): void;

	/** Drop every pending value and release timers/listeners permanently. */
	Dispose(): void;

	/** Number of pending values. */
	Size(): number;

	/** Typed snapshot of the queue's counters. */
	Stats(): KeyedRetryQueueStats;
}

/**
 * Create a keyed latest-value retry queue for per-resource readiness.
 */
export const CreateKeyedRetryQueue = <Value = any>(
	Options: KeyedRetryQueueOptions<Value>,
): KeyedRetryQueue<Value> => {
	const Pending = new Map<string, Value>();

	const RetryMs = Options.RetryMs ?? 250;

	const MaxRetries = Options.MaxRetries ?? 40;

	const MaxKeys = Options.MaxKeys ?? 4096;

	const Overflow: QueueOverflow = Options.Overflow ?? "DropOldest";

	const Bounded = Number.isFinite(MaxKeys) && MaxKeys > 0;

	const Events = Options.Events ?? READY_EVENTS;

	const Clock = Options.Clock ?? SystemClock;

	let Timer: Timer | undefined;

	let Attempts = 0;

	let RemoveListeners: (() => void) | undefined;

	let Disposed = false;

	const Counters = {
		Applied: 0,

		Cleared: 0,

		Deleted: 0,

		Dropped: 0,

		Failed: 0,

		Replaced: 0,

		Retries: 0,

		Submitted: 0,
	};

	/** Stop the retry timer and reset its attempt budget. */
	const StopTimer = (): void => {
		if (Timer !== undefined) {
			Timer.Cancel();

			Timer = undefined;
		}

		Attempts = 0;
	};

	/** Remove the ready-event listeners. */
	const DisarmListeners = (): void => {
		const Remove = RemoveListeners;

		RemoveListeners = undefined;

		try {
			Remove?.();
		} catch {
			/* listener cleanup is best-effort */
		}
	};

	/** Subscribe to the ready events once, lazily. */
	const ArmListeners = (): void => {
		if (Disposed || RemoveListeners) return;

		const Target = ResolveReadyTarget(Options.Target);

		if (!Target) return;

		const Attached: string[] = [];

		const OnReady = (): void => Retry();

		for (const Event of Events) {
			try {
				Target.addEventListener(Event, OnReady);

				Attached.push(Event);
			} catch {
				/* swallow-policy: justified expected event unsupported on this host */
			}
		}

		if (Attached.length > 0) {
			RemoveListeners = () => {
				for (const Event of Attached) {
					try {
						Target.removeEventListener(Event, OnReady);
					} catch {
						/* listener cleanup is best-effort */
					}
				}
			};
		}
	};

	/** Re-apply every pending value; drop successes and reschedule while work remains. */
	const Retry = (): void => {
		if (Disposed || Pending.size === 0) return;

		Counters.Retries += 1;

		for (const [Key, Value] of Array.from(Pending)) {
			let Applied = false;

			try {
				Applied = Options.TryApply(Key, Value) === true;
			} catch {
				Counters.Failed += 1;

				Applied = false;
			}

			if (Applied) {
				Counters.Applied += 1;

				Pending.delete(Key);
			}
		}

		if (Pending.size === 0) {
			StopTimer();

			DisarmListeners();

			return;
		}

		if (Attempts >= MaxRetries || Timer !== undefined) return;

		Attempts += 1;

		Timer = ScheduleTimeout(
			Clock,

			() => {
				Timer = undefined;

				Retry();
			},

			RetryMs,
		);
	};

	/** Store/replace one value and retry immediately. */
	const Set = (Key: string, Value: Value): void => {
		if (Disposed) return;

		if (Pending.has(Key)) {
			Counters.Replaced += 1;
		} else {
			if (Bounded && Pending.size >= MaxKeys) {
				if (Overflow === "DropNewest") {
					Counters.Dropped += 1;

					return;
				}

				const Oldest = Pending.keys().next().value;

				if (Oldest !== undefined) Pending.delete(Oldest);

				Counters.Dropped += 1;
			}

			Counters.Submitted += 1;
		}

		Pending.set(Key, Value);

		Attempts = 0;

		ArmListeners();

		Retry();
	};

	/** Drop one pending value. */
	const Delete = (Key: string): void => {
		if (Pending.delete(Key)) Counters.Deleted += 1;

		if (Pending.size === 0) {
			StopTimer();

			DisarmListeners();
		}
	};

	/** Drop every pending value, timer and listener. */
	const Clear = (): void => {
		Counters.Cleared += Pending.size;

		Pending.clear();

		StopTimer();

		DisarmListeners();
	};

	/** Drop every pending value and release timers/listeners permanently. */
	const Dispose = (): void => {
		if (Disposed) return;

		Disposed = true;

		Counters.Cleared += Pending.size;

		Pending.clear();

		StopTimer();

		DisarmListeners();
	};

	return {
		Clear,

		Delete,

		Dispose,

		Retry,

		Set,

		Size: () => Pending.size,

		Stats: () =>
			CreateContainer<KeyedRetryQueueStatsKind>("KeyedRetryQueueStats", {
				Applied: ToContainerCount(Counters.Applied),

				Cleared: ToContainerCount(Counters.Cleared),

				Deleted: ToContainerCount(Counters.Deleted),

				Dropped: ToContainerCount(Counters.Dropped),

				Failed: ToContainerCount(Counters.Failed),

				Pending: ToContainerCount(Pending.size),

				Replaced: ToContainerCount(Counters.Replaced),

				Retries: ToContainerCount(Counters.Retries),

				Submitted: ToContainerCount(Counters.Submitted),
			}),
	};
};

/** Options for `OnServicesReady`. */
export interface OnServicesReadyOptions {
	/** Remove the listener after the first event; default `true`. */
	Once?: boolean;

	/** Ready events to subscribe to; defaults to `READY_EVENTS`. */
	Events?: readonly string[];

	/** Explicit event target; defaults to `window` then `globalThis`. */
	Target?: ReadyEventTarget | null;
}

/**
 * Subscribe to the workbench readiness events; returns a cleanup function.
 * A host without an event target gets a no-op cleanup.
 */
export const OnServicesReady = (
	Callback: () => void,

	Options: OnServicesReadyOptions = {},
): (() => void) => {
	const Target = ResolveReadyTarget(Options.Target);

	if (!Target) return () => {};

	const Events = Options.Events ?? READY_EVENTS;

	const Once = Options.Once !== false;

	const Attached: string[] = [];

	let Removed = false;

	/** Remove every attached event handler. */
	const Remove = (): void => {
		if (Removed) return;

		Removed = true;

		for (const Event of Attached) {
			try {
				Target.removeEventListener(Event, Handler);
			} catch {
				/* listener cleanup is best-effort */
			}
		}
	};

	/** Run the callback once (or every time when `Once` is false). */
	const Handler = (): void => {
		if (Once) Remove();

		try {
			Callback();
		} catch (Failure) {
			// A readiness listener must not break its peers, but its failure
			// is recorded through the shared structured diagnostic registry.
			RecordDiagnostic(
				DiagnosticEvent.BridgeHandlerFailed,

				Failure instanceof Error ? Failure.message : String(Failure),

				{
					FailureName:
						Failure instanceof Error
							? Failure.name
							: typeof Failure,
					Source: "ServiceReadiness.ts:OnServicesReady.Callback",
				},
			);
		}
	};

	for (const Event of Events) {
		try {
			Target.addEventListener(
				Event,

				Handler,

				Once ? { once: true } : undefined,
			);

			Attached.push(Event);
		} catch {
			/* swallow-policy: justified expected event unsupported on this host */
		}
	}

	return Remove;
};
