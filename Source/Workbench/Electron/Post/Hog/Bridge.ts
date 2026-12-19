/**
 * # Sky/Source/Workbench/Electron/Post/Hog/Bridge.ts: development-only PostHog analytics bridge with throttled marks and error capture.
 *
 * @module Workbench/Electron/Post/Hog/Bridge
 *
 * ## Contract
 *
 * - Side-effect module: when `import.meta.env.DEV` is true, `Initialize()` runs; it returns immediately in production and when `LoadPostHog()` returns null.
 * - `PostHogEnabled` is true only when `Capture !== "false"` and `Report !== "false"`; `Capture=false` disables PostHog regardless of `Report`.
 * - Reads configuration from `import.meta.env`: `Authorize` (API key), `Beam` (host, default `https://eu.i.posthog.com`), `Throttle` (default `5`), `Buffer` (default `3000`), `Batch` (default `20`), `Brand`, `Replay`, `Ask` and `Cap` (default `7`).
 * - `LoadPostHog` injects `array.js` from the assets host and initialises PostHog with autocapture, pageview, pageleave, uncaught-error and unhandled-rejection capture disabled, memory persistence, and per-name rate limiting.
 * - Marks from `PerformanceObserver` (`mark` and `measure` entries whose name starts with `land:`) are routed by `ComponentMap` to per-component buffers and flushed in chunks of `Batch` every `Buffer` ms; names containing `error` go immediately to `captureException`.
 * - `capture` is throttled per event name (`Throttle * 2` per 10 s window); `captureException` is throttled per 200-character message signature and by a global `Cap` limit per 10 s window; dropped counts are reported every 10 s as `land:sky:throttle-dropped`.
 * - Installs `window.onerror`, `unhandledrejection`, `console.error`/`console.warn` wrappers, `window._Catch`, a capture-phase resource error listener, `load` boot timing and `visibilitychange` session start/end/flush hooks.
 * - Event taxonomy categories: `exthost`, `cocoon`, `wind`, `sky`, `ipc`, `vscode`, `console`, `resource`, `boot`, `session`; all events carry `$component`.
 *
 * ## Limits
 *
 * - Development only: production builds skip initialisation, so no analytics, wrappers or listeners are installed.
 * - Network failure or a missing script resolves `LoadPostHog()` to null and leaves analytics off.
 * - Throttling drops events by design; dropped counts are aggregated and emitted once per 10 s window.
 * - `console.error`/`console.warn` wrappers call the original methods first; `console.warn` emits only a `land:console:warn` mark, not a PostHog event.
 */

declare global {
	interface ImportMetaEnv {
		/** PostHog project API key. */
		readonly Authorize?: string;

		/** PostHog ingestion host. */
		readonly Beam?: string;

		/** Master telemetry kill switch; `"false"` disables all capture. */
		readonly Capture?: string;

		/** PostHog enable flag; `"false"` disables PostHog. */
		readonly Report?: string;

		/** Per-name event rate cap per 10 s window. */
		readonly Throttle?: string;

		/** Per-component mark batch window in milliseconds. */
		readonly Buffer?: string;

		/** Maximum marks per PostHog batch. */
		readonly Batch?: string;

		/** Stable distinct-ID seed for the PostHog bootstrap. */
		readonly Brand?: string;

		/** Enables session recording when `"true"`. */
		readonly Replay?: string;

		/** Enables surveys when `"true"`. */
		readonly Ask?: string;

		/** Global exception capture cap per 10 s window. */
		readonly Cap?: string;
	}

	interface Window {
		/** Loaded PostHog client, when the SDK script has initialised. */
		posthog?: PostHogClient;

		/** VS Code unexpected-error hook that reports to PostHog. */
		_Catch?: (Error: unknown) => void;
	}
}

/** Minimal PostHog client surface used by the bridge. */
interface PostHogClient {
	/** Initialises the client with the API token and options. */
	init: (Token: string, Options: Record<string, unknown>) => void;

	/** Registers super properties on the client. */
	register?: (Properties: Record<string, unknown>) => void;

	/** Captures one event with optional properties. */
	capture: (Event: string, Properties?: Record<string, unknown>) => void;

	/** Captures one exception with optional properties. */
	captureException: (
		Error: unknown,

		Properties?: Record<string, unknown>,
	) => void;
}

// Read configuration from `import.meta.env` injection set by
// astro.config.ts `vite.define`. Hardcoded fallback keeps a fresh clone
// working before `.env.Land.PostHog` is sourced.
/** PostHog API key from `import.meta.env.Authorize`, defaulting to empty. */
const PostHogAPIKey = (import.meta.env.Authorize as string | undefined) ?? "";

/** PostHog host from `import.meta.env.Beam`, defaulting to `https://eu.i.posthog.com`. */
const PostHogHost =
	(import.meta.env.Beam as string | undefined) ?? "https://eu.i.posthog.com";

// `Capture=false` is the master telemetry kill switch shared with
// Mountain / Cocoon. Honored regardless of `Report` so a single env
// flip stops every Sky PostHog + OTLP emit. Distinct from
// `.env.Land.Diagnostics`'s `Disable` (polyfill / shim kill switch).
/** True unless `Capture` is `"false"`. */
const TelemetryCaptureEnabled =
	(import.meta.env.Capture as string | undefined) !== "false";

/** True when telemetry capture and PostHog reporting are both enabled. */
const PostHogEnabled =
	TelemetryCaptureEnabled &&
	(import.meta.env.Report as string | undefined) !== "false";

// Sky was hitting PostHog's built-in rate limiter (observed as
// `[PostHog.js] This capture call is ignored due to client rate limiting.`
// in the webview console). Apply our own rate cap + a larger batch window
// so we stay under the client-side limit without dropping the error path.
/** Per-name event rate cap per 10 s window, from `Throttle` (default `5`). */
const PostHogMaxEventsPerSecond = Number(import.meta.env.Throttle ?? "5");

/** Per-component mark batch window in milliseconds, from `Buffer` (default `3000`). */
const PostHogBatchWindowMs = Number(import.meta.env.Buffer ?? "3000");

/** Maximum marks per PostHog batch, from `Batch` (default `20`). */
const PostHogBatchMax = Number(import.meta.env.Batch ?? "20");

/** Stable distinct-ID seed from `Brand`, or empty to generate one. */
const PostHogDistinctIDSeed =
	(import.meta.env.Brand as string | undefined) ?? "";

/** Returns the persisted `land-posthog-id` value, generating and storing one on first use. */
const GetOrCreateSkyIdentifier = (): string => {
	const StorageKey = "land-posthog-id";

	const Existing = localStorage.getItem(StorageKey);

	if (Existing) return Existing;

	const Generated = `land-dev-sky-${Math.random().toString(36).slice(2, 10)}`;

	localStorage.setItem(StorageKey, Generated);

	return Generated;
};

/** Injects the PostHog SDK script and resolves the initialised client, or `null` when disabled or failed. */
const LoadPostHog = async (): Promise<PostHogClient | null> => {
	if (!PostHogEnabled) return null;

	try {
		if (window.posthog) return window.posthog;

		const AssetsHost = PostHogHost.replace("://", "://")
			.replace("//eu.i.", "//eu-assets.i.")
			.replace("//us.i.", "//us-assets.i.");

		return await new Promise<PostHogClient | null>((Resolve) => {
			const Script = document.createElement("script");

			Script.src = `${AssetsHost}/static/array.js`;

			Script.async = true;

			Script.onload = () => {
				const PH = window.posthog;

				if (PH) {
					PH.init(PostHogAPIKey, {
						advanced_disable_decide: true,
						api_host: PostHogHost,
						autocapture: false,
						bootstrap: {
							distinctID: PostHogDistinctIDSeed
								? PostHogDistinctIDSeed
								: GetOrCreateSkyIdentifier(),
						},
						// posthog-js's built-in exception
						// autocapture fires `$exception` events from
						// window.onerror / unhandledrejection without
						// the rich Error stack data, producing the
						// `$$_posthog_breakdown_null_$$` bucket on the
						// Exceptions Type Breakdown chart. Sky has its
						// own typed `land:resource:error` and
						// window.onerror/unhandledrejection handlers
						// below that preserve the message + source; turn
						// the SDK's built-in capture off so it stops
						// duplicating with null-property events.
						capture_pageleave: false,
						capture_pageview: false,
						capture_uncaught_errors: false,
						capture_unhandled_promise_rejections: false,
						disable_external_dependency_loading: true,
						disable_session_recording:
							import.meta.env.Replay === "true" ? false : true,
						disable_surveys:
							import.meta.env.Ask === "true" ? false : true,
						// Reduce client-side rate-limit pressure.
						// posthog-js enforces a request rate internally;
						// these settings keep us well below its cap so the
						// `ignored due to client rate limiting` warning
						// stops firing.
						loaded: (Instance: PostHogClient) => {
							Instance.register?.({
								$app: "fiddee",
								$app_version: "0.0.1",
								$build_mode: "debug",
								$platform: navigator.platform,
								$tier: "sky",
							});

							Resolve(Instance);
						},
						persistence: "memory",
						rate_limiting: {
							events_burst_limit: Math.max(
								10,

								PostHogMaxEventsPerSecond * 2,
							),
							events_per_second: PostHogMaxEventsPerSecond,
						},
					});
				} else {
					Resolve(null);
				}
			};

			Script.onerror = () => Resolve(null);

			document.head.appendChild(Script);
		});
	} catch {
		return null;
	}
};

// Component mapping: mark prefix → PostHog $component value
/** Maps a `land:<category>:*` mark category to its PostHog `$component` value. */
const ComponentMap: Record<string, string> = {
	boot: "sky",

	cocoon: "cocoon",

	console: "vscode",

	exthost: "extension-host",

	ipc: "ipc",

	resource: "sky",

	session: "all",

	sky: "sky",

	vscode: "vscode",

	wind: "wind",
};

/** One buffered `performance.mark`/`measure` entry awaiting a batched PostHog capture. */
interface BufferedMark {
	/** Full mark name, e.g. `land:sky:render`. */
	Name: string;

	/** PostHog `$component` value. */
	Component: string;

	/** Second colon-separated segment of the mark name. */
	Category: string;

	/** Remaining colon-separated segments of the mark name. */
	Action: string;

	/** Absolute timestamp in milliseconds. */
	TimestampMs: number;

	/** Measure duration in milliseconds, or `0` for marks. */
	DurationMs: number;

	/** Optional mark/measure detail payload. */
	Detail: unknown;
}

// Client-side throttle. posthog-js's CDN `array.js` ignores the
// `rate_limiting` config option; its internal limiter caps at
// 10 events per event-name per 10 s and silently drops overflow
// with the `ignored due to client rate limiting` console warning.
// Dropping here instead means the warning never fires AND the
// PostHog dashboard gets a single "dropped=N" reporting event
// per window so volume loss is visible.
//
// Exceptions share the posthog-js `$exception` event-name slot, so a
// single workbench boot's worth of CSP refusals / console.error /
// unhandledrejection callbacks used to blow straight through the
// 10 / 10 s cap. Throttle them by a stable signature (first 200 chars
// of the message) so unique exceptions still reach PostHog while
// bursts of the *same* exception collapse into one.
/** Length of every throttle window in milliseconds. */
const ThrottleWindowMs = 10_000;

/** Per-event-name capture cap per window. */
const ThrottleLimitPerName = Math.max(1, PostHogMaxEventsPerSecond * 2);

/** Per-signature exception capture cap per window. */
const ExceptionThrottleLimitPerSignature = Math.max(1, ThrottleLimitPerName);

// Global exception cap. posthog-js's CDN `array.js` enforces a hard
// 10 events / 10 s per event-name limit on `$exception` - all our
// `captureException` calls share that single slot regardless of
// signature. Without a *global* counter we can still flood the cap by
// firing 11 unique signatures × 1 each. Cap total exception captures
// to a value safely below posthog-js's own limit (7/10 s by default),
// leaving a margin for the `throttle-dropped` summary event and any
// explicit `PH.capture("land:*")` calls that happen to share the slot.
/** Global exception capture cap per window, from `Cap` (default `7`). */
const ExceptionGlobalLimit = Math.max(
	1,

	Number(import.meta.env.Cap ?? "7"),
);

/** Per-event-name throttle counters. */
const ThrottleCounters = new Map<string, { Count: number; ResetAt: number }>();

/** Dropped capture counts per event name since the last drain. */
const ThrottleDropped = new Map<string, number>();

/** Per-signature exception throttle counters. */
const ExceptionCounters = new Map<string, { Count: number; ResetAt: number }>();

/** Dropped exception counts per signature since the last drain. */
const ExceptionDropped = new Map<string, number>();

/** Exception captures used in the current global window. */
let ExceptionGlobalCount = 0;

/** Reset timestamp for the global exception window. */
let ExceptionGlobalResetAt = 0;

/** Exception captures dropped by the global cap since the last drain. */
let ExceptionGlobalDropped = 0;

/** Returns true and records a drop when `Name` exceeds its per-window cap. */
const ShouldThrottle = (Name: string): boolean => {
	const Now = Date.now();

	const Entry = ThrottleCounters.get(Name);

	if (!Entry || Entry.ResetAt <= Now) {
		ThrottleCounters.set(Name, {
			Count: 1,
			ResetAt: Now + ThrottleWindowMs,
		});

		return false;
	}

	Entry.Count += 1;

	if (Entry.Count > ThrottleLimitPerName) {
		ThrottleDropped.set(Name, (ThrottleDropped.get(Name) ?? 0) + 1);

		return true;
	}

	return false;
};

// Build a stable signature for an exception. Uses the first 200 chars of the
// message (or the `String(Error)` fallback) so identical errors from
// different call sites still collapse onto one counter. Avoids stack-trace
// fingerprinting because addresses / minified names drift between builds.
/** Builds the 200-character throttle signature for an exception. */
const ExceptionSignature = (Error: unknown): string => {
	if (Error && typeof Error === "object" && "message" in Error) {
		const Message = String((Error as { message: unknown }).message ?? "");

		return Message.slice(0, 200) || "unknown";
	}

	return String(Error).slice(0, 200) || "unknown";
};

/** Returns true and records a drop when an exception exceeds the global or per-signature cap. */
const ShouldThrottleException = (Signature: string): boolean => {
	const Now = Date.now();

	// Global exception cap first - posthog-js's `$exception` slot fills
	// up regardless of signature, so a diverse-error boot can still
	// blow through the CDN limiter unless the *total* is capped.
	if (ExceptionGlobalResetAt <= Now) {
		ExceptionGlobalCount = 1;

		ExceptionGlobalResetAt = Now + ThrottleWindowMs;
	} else {
		ExceptionGlobalCount += 1;

		if (ExceptionGlobalCount > ExceptionGlobalLimit) {
			ExceptionGlobalDropped += 1;

			return true;
		}
	}

	const Entry = ExceptionCounters.get(Signature);

	if (!Entry || Entry.ResetAt <= Now) {
		ExceptionCounters.set(Signature, {
			Count: 1,
			ResetAt: Now + ThrottleWindowMs,
		});

		return false;
	}

	Entry.Count += 1;

	if (Entry.Count > ExceptionThrottleLimitPerSignature) {
		ExceptionDropped.set(
			Signature,

			(ExceptionDropped.get(Signature) ?? 0) + 1,
		);

		return true;
	}

	return false;
};

/** Emits one `land:sky:throttle-dropped` summary when any drops are pending and clears the counters. */
const DrainThrottleMetrics = (PH: PostHogClient): void => {
	if (
		ThrottleDropped.size === 0 &&
		ExceptionDropped.size === 0 &&
		ExceptionGlobalDropped === 0
	) {
		return;
	}

	const Summary: Record<string, number> = {};

	for (const [Name, Count] of ThrottleDropped.entries()) {
		Summary[Name] = Count;
	}

	ThrottleDropped.clear();

	const ExceptionSummary: Record<string, number> = {};

	for (const [Signature, Count] of ExceptionDropped.entries()) {
		ExceptionSummary[Signature] = Count;
	}

	ExceptionDropped.clear();

	const GlobalDropped = ExceptionGlobalDropped;

	ExceptionGlobalDropped = 0;

	// Single event per window - counted as one against the
	// throttle itself, so always safe under the limit.
	try {
		PH.capture("land:sky:throttle-dropped", {
			$component: "sky",
			dropped: Summary,
			dropped_exceptions: ExceptionSummary,
			dropped_exceptions_global: GlobalDropped,
			exception_global_limit: ExceptionGlobalLimit,
			window_ms: ThrottleWindowMs,
		});
	} catch {}
};

/** Initialises PostHog, wraps capture with throttles, and installs observers and error hooks. */
const Initialize = async (): Promise<void> => {
	// Belt-and-braces production gate. The single caller below is already
	// wrapped in `if (import.meta.env.DEV) {...}`, but Vite's tree-shake
	// only drops Initialize entirely when nothing else references it.
	// Adding the inner gate guarantees every string literal / object
	// payload constructed from this point on is dead-coded by Vite even
	// if a future caller forgets the outer gate.
	if (!import.meta.env.DEV) return;

	const Raw = await LoadPostHog();

	if (!Raw) return;

	// Wrap `capture` + `captureException` with the throttle so every
	// consumer in this module (and anywhere else that uses the
	// returned `PH` handle) gets the same drop semantics.
	const PH: PostHogClient = {
		...Raw,

		capture: (Name: string, Properties?: Record<string, unknown>) => {
			if (ShouldThrottle(Name)) return;

			return Raw.capture(Name, Properties);
		},

		captureException: (
			Error: unknown,

			Properties?: Record<string, unknown>,
		) => {
			// Exceptions share the posthog-js `$exception` event-name
			// slot for the purposes of its internal limiter, so a
			// bursty stream (workbench boot produces dozens of
			// duplicate CSP refusals, hook callbacks, etc.) used to
			// blow through the 10/10 s cap and surface as
			// "ignored due to client rate limiting" in the webview
			// console. Collapse by message signature here so unique
			// exceptions still reach PostHog and bursts of the same
			// error show up as a single `throttle-dropped` summary.
			const Signature = ExceptionSignature(Error);

			if (ShouldThrottleException(Signature)) return;

			return Raw.captureException(Error, Properties);
		},
	};

	// Periodic drain of dropped-event counters so the PostHog
	// dashboard sees *that* we dropped events even when every
	// capture of the affected name was rate-limited.
	const DrainTimer = setInterval(
		() => DrainThrottleMetrics(Raw),

		ThrottleWindowMs,
	);

	(DrainTimer as unknown as { unref?: () => void }).unref?.();

	// Wire up Output's polyfill telemetry hook. The polyfills load
	// long before this bridge runs, so they install
	// `globalThis.__LAND_POLYFILL_TELEMETRY__` early as a no-op and we
	// swap in a real handler here. Categories are kept low-cardinality
	// (e.g. `ipc.fire-and-forget`, `polyfill.install`) so the
	// `$exception` slot can be grouped sensibly in PostHog. The detail
	// payload is passed through under `polyfill_*` properties so it
	// doesn't collide with PH's reserved `$exception_*` keys.
	const PolyfillTelemetry = (
		globalThis as {
			__LAND_POLYFILL_TELEMETRY__?: {
				Set: (
					H: (
						Category: string,

						Error: unknown,

						Detail?: Record<string, unknown>,
					) => void,
				) => void;
			};
		}
	).__LAND_POLYFILL_TELEMETRY__;

	PolyfillTelemetry?.Set((Category, RawError, Detail) => {
		const ErrorObj =
			RawError instanceof Error
				? RawError
				: new Error(
						typeof RawError === "string"
							? RawError
							: `polyfill[${Category}] failure`,
					);

		const Properties: Record<string, unknown> = {
			$exception_origin: "polyfill",
			$exception_type: `land:polyfill:${Category}`,
			polyfill_category: Category,
		};

		if (Detail) {
			for (const [Key, Value] of Object.entries(Detail)) {
				Properties[`polyfill_${Key.toLowerCase()}`] = Value;
			}
		}

		PH.captureException(ErrorObj, Properties);
	});

	// Per-component buffers - flushed independently
	const Buffers = new Map<string, BufferedMark[]>();

	const Timers = new Map<string, ReturnType<typeof setTimeout>>();

	const MaxPerFlush = PostHogBatchMax;

	/** Flushes a component's buffered marks in chunks of `MaxPerFlush`. */
	const FlushComponent = (Component: string) => {
		Timers.delete(Component);

		const Buffer = Buffers.get(Component);

		if (!Buffer || Buffer.length === 0) return;

		const Marks = Buffer.splice(0);

		// Split into chunks of MaxPerFlush
		for (let I = 0; I < Marks.length; I += MaxPerFlush) {
			const Chunk = Marks.slice(I, I + MaxPerFlush);

			PH.capture(`land:${Component}:marks`, {
				$component: Component,
				first_mark_ms: Chunk[0]?.TimestampMs,
				last_mark_ms: Chunk[Chunk.length - 1]?.TimestampMs,
				mark_count: Chunk.length,
				marks: Chunk,
			});
		}
	};

	/** Flushes every component buffer. */
	const FlushAll = () => {
		for (const Component of Buffers.keys()) {
			FlushComponent(Component);
		}
	};

	/** Appends `Mark` to its component buffer and schedules a flush when none is pending. */
	const BufferMark = (Mark: BufferedMark) => {
		const Component = Mark.Component;

		if (!Buffers.has(Component)) Buffers.set(Component, []);

		Buffers.get(Component)!.push(Mark);

		if (!Timers.has(Component)) {
			Timers.set(
				Component,

				setTimeout(
					() => FlushComponent(Component),

					PostHogBatchWindowMs,
				),
			);
		}
	};

	// PerformanceObserver - routes to component buffers
	const Observer = new PerformanceObserver((List) => {
		for (const Entry of List.getEntries()) {
			if (!Entry.name.startsWith("land:")) continue;

			const Parts = Entry.name.split(":");

			const Category = Parts[1] || "unknown";

			const Action = Parts.slice(2).join(":");

			const Component = ComponentMap[Category] || "all";

			const IsError = Entry.name.includes("error");

			if (IsError) {
				// Errors sent immediately with full component context
				PH.captureException(new Error(Entry.name), {
					$component: Component,
					$exception_message: Action,
					$exception_origin: "performance.mark",
					$exception_type: `land:${Category}`,
					detail: (Entry as PerformanceEntry & { detail?: unknown })
						.detail,
					timestamp_ms: performance.timeOrigin + Entry.startTime,
				});
			} else {
				BufferMark({
					Action,
					Category,
					Component,
					Detail: (Entry as PerformanceEntry & { detail?: unknown })
						.detail,
					DurationMs:
						Entry.entryType === "measure"
							? (Entry as PerformanceMeasure).duration
							: 0,
					Name: Entry.name,
					TimestampMs: performance.timeOrigin + Entry.startTime,
				});
			}
		}
	});

	Observer.observe({ buffered: true, type: "mark" });

	Observer.observe({ buffered: true, type: "measure" });

	addEventListener("visibilitychange", () => {
		if (document.visibilityState === "hidden") FlushAll();
	});

	// === Error capture: window.onerror ===
	window.addEventListener("error", (Event) => {
		if (!Event.message || Event.message === "Script error.") return;

		PH.captureException(Event.error || new Error(Event.message), {
			$component: "vscode",
			$exception_colno: Event.colno,
			$exception_lineno: Event.lineno,
			$exception_origin: "window.onerror",
			$exception_source: Event.filename,
		});
	});

	// === Error capture: unhandled promise rejections ===
	window.addEventListener("unhandledrejection", (Event) => {
		const Reason = Event.reason;

		if (!Reason) return;

		const Message = String(Reason.message || Reason);

		if (Message.includes("Canceled")) return;

		PH.captureException(
			Reason instanceof Error ? Reason : new Error(Message),

			{
				$component: "vscode",
				$exception_origin: "unhandledrejection",
			},
		);
	});

	// === Error capture: console.error → PostHog + OTEL ===
	const OriginalConsoleError = console.error;

	let ConsoleErrorCount = 0;

	console.error = (...Args: unknown[]) => {
		OriginalConsoleError.apply(console, Args);

		ConsoleErrorCount++;

		const Message = Args.map(String).join(" ").slice(0, 500);

		if (
			Message.includes("Canceled") ||
			Message.includes("[PostHog.js]") ||
			Message.includes("sourceMappingURL")
		)
			return;

		try {
			performance.mark("land:console:error", {
				detail: { count: ConsoleErrorCount, message: Message },
			});
		} catch {}

		PH.captureException(new Error(Message), {
			$component: "vscode",
			$exception_count: ConsoleErrorCount,
			$exception_origin: "console.error",
		});
	};

	// === Warning capture: console.warn → OTEL only ===
	const OriginalConsoleWarn = console.warn;

	let ConsoleWarnCount = 0;

	console.warn = (...Args: unknown[]) => {
		OriginalConsoleWarn.apply(console, Args);

		ConsoleWarnCount++;

		const Message = Args.map(String).join(" ").slice(0, 500);

		try {
			performance.mark("land:console:warn", {
				detail: { count: ConsoleWarnCount, message: Message },
			});
		} catch {}
	};

	// === VS Code error hook ===
	window._Catch = (Error: unknown) => {
		const Message =
			Error instanceof globalThis.Error ? Error.message : String(Error);

		PH.captureException(
			Error instanceof globalThis.Error
				? Error
				: new globalThis.Error(Message),

			{
				$component: "vscode",
				$exception_origin: "vscode.onUnexpectedError",
			},
		);

		try {
			performance.mark("land:vscode:error", {
				detail: { message: Message.slice(0, 200) },
			});
		} catch {}
	};

	// === Resource load failures (capture phase) ===
	window.addEventListener(
		"error",

		(Event) => {
			const Target = Event.target as HTMLElement | null;

			if (Target && (Target as unknown) !== window && "src" in Target) {
				PH.capture("land:resource:error", {
					$component: "sky",
					src: (Target as HTMLScriptElement).src?.slice(0, 200),
					tag: Target.tagName,
				});

				try {
					performance.mark("land:resource:error", {
						detail: {
							src: (Target as HTMLScriptElement).src?.slice(
								0,

								200,
							),
							tag: Target.tagName,
						},
					});
				} catch {}
			}
		},

		true,
	);

	// === Boot timing ===
	window.addEventListener("load", () => {
		const Navigation = performance.getEntriesByType(
			"navigation",
		)[0] as PerformanceNavigationTiming;

		if (Navigation) {
			PH.capture("land:boot:timing", {
				$component: "sky",
				dom_complete_ms: Navigation.domComplete,
				dom_interactive_ms: Navigation.domInteractive,
				load_event_ms: Navigation.loadEventEnd,
				ttfb_ms: Navigation.responseStart - Navigation.requestStart,
			});
		}
	});

	// === Session lifecycle ===
	addEventListener("visibilitychange", () => {
		if (document.visibilityState === "hidden") {
			PH.capture("land:session:end", {
				$component: "all",
				console_errors: ConsoleErrorCount,
				console_warns: ConsoleWarnCount,
			});
		}
	});

	PH.capture("land:session:start", { $component: "all" });
};

if (import.meta.env.DEV) {
	Initialize().catch(() => {});
}

/** Empty default export; the module side effect starts analytics in development. */
export default {};
