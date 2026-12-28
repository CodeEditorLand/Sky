/**
 * # Element/Sky/Source/Function/Sky/Bridge/ServiceReadiness.ts: shared readiness gate, async wait and keyed retry queue for Sky installers.
 *
 * ## Contract
 *
 * - `CreateServiceGate(<Options>) -> <Gate>`: readiness is derived once from `Ready` (or the `Requires` key list) and evaluated against the live `__CEL_SERVICES__` bag at dispatch time. `WhenReady(<Apply>, <Key>?)` runs `<Apply>` immediately when the gate is ready and has no backlog; otherwise it queues the call. Queued calls run in FIFO order, except that a keyed call replaces the earlier pending call with the same key in place (latest payload wins). The queue drains on `cel:services-ready` / `cel:workbench-ready` and on a bounded poll (`RetryMs`, default 50 ms; `MaxRetries`, default 400). One rejected call never drops the rest. A call returning `false` is retained for the next attempt; `void`/`true` is dropped.
 * - `CreateServiceGate(<Options>) -> <Gate>`: readiness is derived once from `Ready` (or the `Requires` key list) and evaluated against the live `__CEL_SERVICES__` bag at dispatch time. `WhenReady(<Apply>, <Key>?)` runs `<Apply>` immediately when the gate is ready and has no backlog; otherwise it queues the call. Queued calls run in FIFO order, except that a keyed call replaces the earlier pending call with the same key in place (latest payload wins). The queue drains on `cel:services-ready` / `cel:workbench-ready` and on a bounded poll (`RetryMs`, default 50 ms; `MaxRetries`, default 400). One rejected call never drops the rest. A call returning `false` is retained for the next attempt; `void`/`true` is dropped. The pending queue is bounded (`MaxPending`, default 4096; `Overflow`, default `"DropOldest"`) and `Stats()` returns a typed snapshot of the actor counters (enqueued, coalesced, applied, retained, failed, cancelled, dropped, poll attempts, pending).
 * - `WaitForServices(<Options>) -> Promise<Resolved | undefined>`: checks immediately, on the ready events and on a bounded poll; resolves once `Resolve` returns a defined value, or `undefined` after `TimeoutMs`. Always removes its listeners and timers.
 * - `CreateKeyedRetryQueue(<Options>) -> <Queue>`: latest-value queue for per-resource readiness (tree-view create options and data-provider attach). `Set(<Key>, <Value>)` retries immediately and resets the attempt budget; `Retry()` re-applies every entry and drops the ones whose `TryApply` returns `true`; `Delete(<Key>)` drops one entry; `Dispose()` clears the timer, the queue and the ready-event listeners. Keys are bounded (`MaxKeys`, default 4096; `Overflow`, default `"DropOldest"`) and `Stats()` returns the same kind of typed counters.
 * - `OnServicesReady(<Callback>, <Options>?) -> () => void`: subscribes to the ready events (`READY_EVENTS` by default, or the supplied `Events`) and returns a cleanup function. `Once` defaults to `true`.
 * - `DisposeServiceGates()`: disposes every gate created by `CreateServiceGate`. The bridge cleanup calls it and a one-shot `pagehide` listener calls it as a safety net.
 *
 * ## Limits
 *
 * - Timers come from the ambient realm; `RetryMs: 0` (or `MaxRetries: 0`) disables polling for event-only gates. A gate whose poll budget is spent keeps its ready-event listeners while work remains queued, so a later `cel:services-ready` can still drain it.
 * - The gate never interprets the services bag beyond the supplied predicate; each apply closure reads its service handles again at dispatch time.
 * - `WaitForServices` has no global registry: it resolves or times out and cleans itself up. `CreateKeyedRetryQueue` is owned by its caller and cleaned up through `Dispose`.
 */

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
		/* no DOM events available */
	}

	return undefined;
};

/** Attach one handler to every event; returns the cleanup function. */
const AddReadyListeners = (
	Events: readonly string[],

	Handler: () => void,

	Explicit?: ReadyEventTarget | null,
): (() => void) => {
	const Target = ResolveReadyTarget(Explicit);

	if (!Target) return () => {};

	const Attached: string[] = [];

	for (const Event of Events) {
		try {
			Target.addEventListener(Event, Handler);

			Attached.push(Event);
		} catch {
			/* skip this event */
		}
	}

	return () => {
		for (const Event of Attached) {
			try {
				Target.removeEventListener(Event, Handler);
			} catch {
				/* listener cleanup is best-effort */
			}
		}
	};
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

/** Typed counter snapshot for one service gate (monotonic except `Pending`). */
export interface ServiceGateStats {
	/** Calls currently waiting in the queue. */
	readonly Pending: number;

	/** Calls admitted to the pending queue. */
	readonly Enqueued: number;

	/** Keyed calls that replaced a queued/older call for the same key. */
	readonly Coalesced: number;

	/** Apply runs that returned `void`/`true`. */
	readonly Applied: number;

	/** Apply runs that returned `false` and were retained for a retry. */
	readonly Retained: number;

	/** Apply runs that threw (dropped after the failure is isolated). */
	readonly Failed: number;

	/** Pending calls dropped through `Cancel`, a keyed supersede or `Dispose`. */
	readonly Cancelled: number;

	/** Pending calls evicted/refused by the bounded queue. */
	readonly Dropped: number;

	/** Poll timer ticks run by this gate. */
	readonly PollAttempts: number;
}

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

	/** Poll interval in ms; default 50. `0` disables polling. */
	RetryMs?: number;

	/** Maximum poll attempts; default 400. `0` disables polling. */
	MaxRetries?: number;

	/** Maximum pending calls before overflow; default 4096. `0` or `Infinity` disables the bound. */
	MaxPending?: number;

	/** Which call to drop at capacity; default `"DropOldest"`. */
	Overflow?: QueueOverflow;

	/** Explicit event target (tests / non-DOM hosts); defaults to `window` then `globalThis`. */
	Target?: ReadyEventTarget | null;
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

	/** Typed snapshot of the gate's queue and outcome counters. */
	Stats(): ServiceGateStats;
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
};

/** Arm the one-shot `pagehide` cleanup for gates. */
const ArmPagehideCleanup = (): void => {
	if (PagehideArmed) return;

	const Target = ResolveReadyTarget();

	if (!Target || typeof Target.addEventListener !== "function") return;

	try {
		Target.addEventListener(
			"pagehide",

			() => DisposeServiceGates(),

			{ once: true },
		);

		PagehideArmed = true;
	} catch {
		/* no pagehide on this host */
	}
};

/**
 * Create one bounded readiness gate over `GetServices`.
 */
export const CreateServiceGate = <T = any>(
	Options: ServiceGateOptions<T>,
): ServiceGate<T> => {
	const Events = Options.Events ?? READY_EVENTS;

	const RetryMs = Options.RetryMs ?? 50;

	const MaxRetries = Options.MaxRetries ?? 400;

	const MaxPending = Options.MaxPending ?? 4096;

	const Overflow: QueueOverflow = Options.Overflow ?? "DropOldest";

	const Bounded = Number.isFinite(MaxPending) && MaxPending > 0;

	const Requires = Options.Requires ?? [];

	type Entry = { Key?: string; Apply: GateApply };

	const Pending: Entry[] = [];

	let Timer: ReturnType<typeof setInterval> | undefined;

	let Attempts = 0;

	let RemoveListeners: (() => void) | undefined;

	let Disposed = false;

	const Counters = {
		Applied: 0,

		Cancelled: 0,

		Coalesced: 0,

		Dropped: 0,

		Enqueued: 0,

		Failed: 0,

		PollAttempts: 0,

		Retained: 0,
	};

	/** Read the live services bag without throwing. */
	const Read = (): T | null | undefined => {
		try {
			return Options.GetServices();
		} catch {
			return undefined;
		}
	};

	/** Evaluate the gate's readiness predicate against the live bag. */
	const IsReady = (): boolean => {
		const Services = Read();

		if (Options.Ready) {
			try {
				return !!Options.Ready(Services);
			} catch {
				return false;
			}
		}

		return ServicesHave(Services, ...Requires);
	};

	/** Stop the poll timer and reset its attempt budget. */
	const StopTimer = (): void => {
		if (Timer !== undefined) {
			clearInterval(Timer);

			Timer = undefined;
		}

		Attempts = 0;
	};

	/** Subscribe to the ready events once, lazily. */
	const ArmListeners = (): void => {
		if (Disposed || RemoveListeners) return;

		const Target = ResolveReadyTarget(Options.Target);

		if (!Target) return;

		const Attached: string[] = [];

		const OnReady = (): void => Flush();

		for (const Event of Events) {
			try {
				Target.addEventListener(Event, OnReady);

				Attached.push(Event);
			} catch {
				/* skip this event */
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

	/** Start the bounded poll timer while work is pending. */
	const EnsureTimer = (): void => {
		if (
			Disposed ||
			Timer !== undefined ||
			RetryMs <= 0 ||
			MaxRetries <= 0
		) {
			return;
		}

		Attempts = 0;

		Timer = setInterval(() => {
			Attempts += 1;

			Counters.PollAttempts += 1;

			Flush();

			if (Pending.length === 0 || Attempts > MaxRetries) {
				StopTimer();
			}
		}, RetryMs);
	};

	/** Insert or replace a pending call; keyed entries keep their original position. */
	const Enqueue = (Apply: GateApply, Key?: string): void => {
		if (Key !== undefined) {
			const Existing = Pending.find((Entry) => Entry.Key === Key);

			if (Existing) {
				Existing.Apply = Apply;

				Counters.Coalesced += 1;

				return;
			}
		}

		if (Bounded && Pending.length >= MaxPending) {
			if (Overflow === "DropNewest") {
				Counters.Dropped += 1;

				return;
			}

			Pending.shift();

			Counters.Dropped += 1;
		}

		Pending.push({ Apply, Key });

		Counters.Enqueued += 1;
	};

	/** Drain the queue in order when the gate is ready. */
	const Flush = (): void => {
		if (Disposed) return;

		if (Pending.length === 0) {
			StopTimer();

			DisarmListeners();

			return;
		}

		if (!IsReady()) return;

		const Batch = Pending.splice(0, Pending.length);

		const Retained: Entry[] = [];

		for (const Entry of Batch) {
			try {
				if (Entry.Apply() === false) {
					Counters.Retained += 1;

					Retained.push(Entry);
				} else {
					Counters.Applied += 1;
				}
			} catch {
				Counters.Failed += 1;

				/* one rejected payload must not drop the rest */
			}
		}

		if (Retained.length > 0) Pending.unshift(...Retained);

		if (Pending.length === 0) {
			StopTimer();

			DisarmListeners();
		}
	};

	/** Run now when ready and idle, otherwise queue for the next drain. */
	const WhenReady = (Apply: GateApply, Key?: string): void => {
		if (Disposed) return;

		const Ready = IsReady();

		if (Ready && Key !== undefined) {
			// Keyed gates (statusbar latest-per-id, per-channel service calls)
			// always attempt the current call now; a success supersedes any
			// older queued call for the same key.
			if (Apply() !== false) {
				for (let Index = Pending.length - 1; Index >= 0; Index -= 1) {
					if (Pending[Index]!.Key === Key) {
						Pending.splice(Index, 1);

						Counters.Coalesced += 1;
					}
				}

				Counters.Applied += 1;

				if (Pending.length === 0) {
					StopTimer();

					DisarmListeners();
				}

				return;
			}
		} else if (Ready && Pending.length === 0) {
			if (Apply() !== false) {
				Counters.Applied += 1;

				return;
			}

			Counters.Retained += 1;
		}

		Enqueue(Apply, Key);

		ArmListeners();

		EnsureTimer();
	};

	/** Drop the pending call for one key. */
	const Cancel = (Key: string): void => {
		for (let Index = Pending.length - 1; Index >= 0; Index -= 1) {
			if (Pending[Index]!.Key === Key) {
				Pending.splice(Index, 1);

				Counters.Cancelled += 1;
			}
		}

		if (Pending.length === 0) {
			StopTimer();

			DisarmListeners();
		}
	};

	/** Drop every pending call, timer and listener. */
	const Dispose = (): void => {
		if (Disposed) return;

		Disposed = true;

		Counters.Cancelled += Pending.length;

		Pending.length = 0;

		StopTimer();

		DisarmListeners();

		ActiveGates.delete(Gate);
	};

	const Gate: ServiceGate<T> = {
		Cancel,

		Dispose,

		Flush,

		IsReady,

		PendingCount: () => Pending.length,

		Read,

		Stats: () => ({
			...Counters,

			Pending: Pending.length,
		}),

		WhenReady,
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

	/** Poll interval in ms; default 50. `0` disables polling. */
	RetryMs?: number;

	/** Ready events to subscribe to; defaults to `READY_EVENTS`. */
	Events?: readonly string[];

	/** Explicit event target; defaults to `window` then `globalThis`. */
	Target?: ReadyEventTarget | null;
}

/**
 * Resolve once the workbench services satisfy `Resolve`, or `undefined` when
 * the timeout expires.
 */
export const WaitForServices = async <T = any, R = T>(
	Options: WaitForServicesOptions<T, R>,
): Promise<R | undefined> => {
	/** Check readiness without throwing. */
	const Check = (): R | undefined => {
		try {
			return Options.Resolve(Options.GetServices());
		} catch {
			return undefined;
		}
	};

	const Immediate = Check();

	if (Immediate !== undefined) return Immediate;

	if (typeof setTimeout !== "function") return undefined;

	const TimeoutMs = Options.TimeoutMs ?? 30000;

	const RetryMs = Options.RetryMs ?? 50;

	const Events = Options.Events ?? READY_EVENTS;

	return await new Promise<R | undefined>((Finish) => {
		let Done = false;

		let Timer: ReturnType<typeof setTimeout> | undefined;

		let Poll: ReturnType<typeof setInterval> | undefined;

		let RemoveListeners: (() => void) | undefined;

		/** Settle once and release the timer/listeners. */
		const Complete = (Value: R | undefined): void => {
			if (Done) return;

			Done = true;

			if (Timer !== undefined) clearTimeout(Timer);

			if (Poll !== undefined) clearInterval(Poll);

			try {
				RemoveListeners?.();
			} catch {
				/* listener cleanup is best-effort */
			}

			Finish(Value);
		};

		/** Resolve on the first defined value. */
		const OnCheck = (): void => {
			if (Done) return;

			const Ready = Check();

			if (Ready !== undefined) Complete(Ready);
		};

		RemoveListeners = AddReadyListeners(
			Events,

			OnCheck,

			Options.Target,
		);

		Timer = setTimeout(() => Complete(Check()), TimeoutMs);

		if (RetryMs > 0) Poll = setInterval(OnCheck, RetryMs);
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
}

/** Typed counter snapshot for one keyed retry queue (monotonic except `Pending`). */
export interface KeyedRetryQueueStats {
	/** Values currently waiting in the queue. */
	readonly Pending: number;

	/** `Set` calls that stored a new key. */
	readonly Submitted: number;

	/** `Set` calls that replaced an existing key (latest value wins). */
	readonly Replaced: number;

	/** Retry runs whose `TryApply` returned `true` and dropped the entry. */
	readonly Applied: number;

	/** Retry runs whose `TryApply` threw. */
	readonly Failed: number;

	/** Entries removed through `Delete`. */
	readonly Deleted: number;

	/** Entries evicted/refused by the bounded queue. */
	readonly Dropped: number;

	/** Entries removed through `Clear` or `Dispose`. */
	readonly Cleared: number;

	/** Retry sweeps run while work was pending. */
	readonly Retries: number;
}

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

	let Timer: ReturnType<typeof setTimeout> | undefined;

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
			clearTimeout(Timer);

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
				/* skip this event */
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

		Timer = setTimeout(() => {
			Timer = undefined;

			Retry();
		}, RetryMs);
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

		Stats: () => ({
			...Counters,

			Pending: Pending.size,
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
		} catch {
			/* a readiness listener must not break its peers */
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
			/* skip this event */
		}
	}

	return Remove;
};
