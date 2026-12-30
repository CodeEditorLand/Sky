/**
 * # Sky/Source/Workbench/Electron/OTelBridge.ts: build-baked OTLP span bridge over `land:*` performance entries.
 *
 * ## Contract
 *
 * - `PerformanceObserver` listens for buffered `mark` and `measure` entries whose name starts with `land:`; each becomes a pending span with a random 16-hex-character `spanId` and one per-module random 32-hex-character `traceId`.
 * - First-party Sky marks are emitted through generated `TelemetryEvents`/`TelemetryAttributes` constants from `@codeeditorland/common/Generated/TelemetrySchema/Constants.js`. The observer also sees Rest/Wind/dynamic diagnostic marks (`land:wb:*`, `land:desktop:*`, `land:install:*`, `land:<Tag>:<Message>`, render-check marks) that are outside the closed 102-row schema; it keeps exporting those entries unchanged until their rows/templates are added to the schema owner.
 * - `Flush() -> void`: POSTs one `resourceSpans` payload to `Pipe`; status code is `2` when the span name contains `error`, else `1`.
 * - `Pipe` is `${Pipe env}/v1/traces` under Tauri (`__TAURI_INTERNALS__` defined) and `/v1/traces` otherwise; the env fallback is `http://127.0.0.1:4318`.
 * - `MUST` observe and flush only when `import.meta.env.DEV` is true and both `Capture` and `Emit` env values equal `"true"` (default `"false"`).
 * - `MUST NOT` re-arm the flush timer once the collector is known unreachable (`CollectorAvailable = false`); `ScheduleFlush` and `Flush` both return early.
 * - Default-exports `{}`.
 *
 * ## Limits
 *
 * - Does not write to `console.*` and does not retry or report failed sends; a rejected `fetch` or a synchronous throw marks the collector unavailable for the rest of the page life.
 * - Does not flush on unload unconditionally: only on `visibilitychange` to `hidden`, and only while observing is enabled.
 * - Does not truncate attribute keys; only values are cut to 500 characters.
 * - Collector availability is never re-probed, so one failed POST disables export permanently.
 */

import { BuildInfo } from "@codeeditorland/common/Generated/BuildInfo.js";

import { ProductApplicationName } from "@codeeditorland/common/Generated/ProductIdentity/Constants.js";

import {
	ScheduleTimeout,
	SystemClock,
	type Timer,
} from "@codeeditorland/common/Target/Function/Clock.js";

/** `service.name` attribute reported on every exported span. */
const ServiceName = ProductApplicationName;

/** `service.version` attribute reported on every exported span. */
const ServiceVersion = BuildInfo.Version;

// `Capture=false` is the master telemetry kill shared with Mountain /
// Cocoon. `Emit=false` disables only this pipe.
// Default is "false" so telemetry is completely disabled unless
// explicitly opted in.

/** True only when the `Capture` env value is exactly `"true"`; defaults to false. */
const TelemetryCaptureEnabled = (import.meta.env.Capture ?? "false") === "true";

/** True when `Capture` is enabled and the `Emit` env value is exactly `"true"`; defaults to false. */
const OTLPPipeEnabled =
	TelemetryCaptureEnabled && (import.meta.env.Emit ?? "false") === "true";

// Build-baked endpoint from `import.meta.env.Pipe`
// (`astro.config.ts` Vite define). Falls back to the docker-compose
// default if the env var is missing. In the Vite dev server, `/v1/traces`
// is proxied; in Tauri desktop it must be the real collector URL.

/** Raw `Pipe` env value or `http://127.0.0.1:4318` when unset. */
const ConfiguredPipe = import.meta.env.Pipe ?? "http://127.0.0.1:4318";

/** OTLP/HTTP traces URL: absolute under Tauri, root-relative `/v1/traces` in a plain browser. */
const Pipe =
	typeof (window as any).__TAURI_INTERNALS__ !== "undefined"
		? `${ConfiguredPipe.replace(/\/$/, "")}/v1/traces`

		: "/v1/traces";

/** Delay between a scheduled flush and the POST, in milliseconds. */
const BatchIntervalMs = 2000;

/** One random 32-hex-character trace ID per page, shared by every exported span. */
const TraceID = Array.from(crypto.getRandomValues(new Uint8Array(16)))
	.map((B) => B.toString(16).padStart(2, "0"))
	.join("");

/** One buffered span awaiting the next flush. */
interface PendingSpan {

	/** Entry name, used as the span name and checked for `error` to pick the status code. */
	Name: string;

	/** Span start as decimal nanoseconds since the epoch. */
	StartTimeUnixNano: string;

	/** Span end as decimal nanoseconds since the epoch. */
	EndTimeUnixNano: string;

	/** Random 16-hex-character span ID. */
	SpanID: string;

	/** Optional `entry.detail` object serialised into span attributes. */
	Detail?: Record<string, unknown>;
}

/** Spans waiting for the next flush; drained with `splice(0)` by `Flush`. */
const Batch: PendingSpan[] = [];

/** Pending flush timer handle, or `null` when no flush is scheduled. */
let FlushTimer: Timer | null = null;

/** `null` until the first POST settles; `false` once a send fails, after which flushes stop. */
let CollectorAvailable: boolean | null = null;

/** Generate one random 16-hex-character span ID. */
const MakeSpanID = (): string =>
	Array.from(crypto.getRandomValues(new Uint8Array(8)))
		.map((B) => B.toString(16).padStart(2, "0"))
		.join("");

/** Convert epoch milliseconds to decimal nanoseconds, truncating the fractional millisecond. */
const HrTimeNano = (Ms: number): string =>
	(BigInt(Math.floor(Ms)) * 1000000n).toString();

/** Arm the flush timer once, unless a timer is pending or the collector is known down. */
const ScheduleFlush = (): void => {

	if (FlushTimer) return;

	// Don't re-arm once we know the collector is unreachable - stops the
	// 2-second fetch/SubresourceLoader allocation loop in the profiler.
	if (CollectorAvailable === false) return;

	FlushTimer = ScheduleTimeout(SystemClock, Flush, BatchIntervalMs);
};

/** Drain `Batch` into one OTLP `resourceSpans` POST; drops the batch when the collector is known down. */
const Flush = (): void => {

	FlushTimer = null;

	if (Batch.length === 0) return;

	const Spans = Batch.splice(0);

	// Skip network if we already know collector is down
	if (CollectorAvailable === false) return;

	// Fire-and-forget telemetry. If Jaeger has CORS enabled, this works.
	// If not, the catch silently marks collector as unavailable.
	// Start Jaeger with CORS:
	//   docker run -e COLLECTOR_OTLP_HTTP_CORS_ALLOWED_ORIGINS='*' \
	//     -e COLLECTOR_OTLP_HTTP_CORS_ALLOWED_HEADERS='Content-Type' \
	//     -p 4318:4318 -p 16686:16686 jaegertracing/jaeger:2
	try {
		fetch(Pipe, {
			body: JSON.stringify({
				resourceSpans: [
					{
						resource: {
							attributes: [
								{
									key: "service.name",

									value: { stringValue: ServiceName },
								},

								{
									key: "service.version",

									value: { stringValue: ServiceVersion },
								},

								{
									key: "browser.user_agent",

									value: { stringValue: navigator.userAgent },
								},
							],
						},

						scopeSpans: [
							{
								scope: {
									name: "land.otel.bridge",
									version: "1.0.0",
								},

								spans: Spans.map((S) => {
									const IsError = S.Name.includes("error");

									const DetailObj = S.Detail as
										Record<string, unknown> | undefined;

									const Attributes = S.Detail
										? Object.entries(S.Detail).map(
												([K, V]) => ({
													key: K,
													value: {
														stringValue: String(
															V,
														).slice(
															0,

															500,
														),
													},
												}),
											)

										: [];

									const Events = IsError
										? [
												{
													attributes: [
														{
															key: "exception.type",
															value: {
																stringValue:
																	S.Name,
															},
														},
														{
															key: "exception.message",
															value: {
																stringValue:
																	String(
																		DetailObj?.[
																			"message"
																		] ||
																			S.Name,
																	).slice(
																		0,

																		500,
																	),
															},
														},
													],
													name: "exception",
													timeUnixNano:
														S.StartTimeUnixNano,
												},
											]
										: [];

									return {
										attributes: Attributes,
										endTimeUnixNano: S.EndTimeUnixNano,
										events: Events,
										kind: 1,
										name: S.Name,
										spanId: S.SpanID,
										startTimeUnixNano: S.StartTimeUnixNano,
										status: IsError
											? {
													code: 2,
													message: String(
														DetailObj?.[
															"message"
														] || "",
													).slice(
														0,

														200,
													),
												}

											: { code: 1 },
										traceId: TraceID,
									};
								}),
							},
						],
					},
				],
			}),
			headers: { "Content-Type": "application/json" },
			method: "POST",
		}).catch(() => {
			CollectorAvailable = false;
		});
	} catch {
		CollectorAvailable = false;
	}
};

// PerformanceObserver: watch all land:* marks and measures

/** Observer that turns each `land:*` entry into a `PendingSpan` and schedules a flush. */
const Observer = new PerformanceObserver((List) => {
	for (const Entry of List.getEntries()) {
		if (!Entry.name.startsWith("land:")) continue;

		const Now = performance.timeOrigin + Entry.startTime;

		const Duration =
			Entry.entryType === "measure"
				? (Entry as PerformanceMeasure).duration
				: 0;

		Batch.push({
			Detail:
				(Entry as any).detail &&
				typeof (Entry as any).detail === "object"
					? (Entry as any).detail
					: undefined,
			EndTimeUnixNano: HrTimeNano(Now + Duration),
			Name: Entry.name,
			SpanID: MakeSpanID(),
			StartTimeUnixNano: HrTimeNano(Now),
		});

		ScheduleFlush();
	}
});

if (import.meta.env.DEV && OTLPPipeEnabled) {

	Observer.observe({ buffered: true, type: "mark" });

	Observer.observe({ buffered: true, type: "measure" });

	// Flush on page unload
	addEventListener("visibilitychange", () => {
		if (document.visibilityState === "hidden") Flush();
	});
}

export default {};
