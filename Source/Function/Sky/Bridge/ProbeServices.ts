/**
 * # Element/Sky/Source/Function/Sky/Bridge/ProbeServices.ts: one-shot diagnostic probe of the `__CEL_SERVICES__` shape.
 *
 * ## Contract
 *
 * - `ProbeServices(<GetServices>) -> void`: runs immediately when `window.__CEL_SERVICES__` exists, otherwise waits once for `cel:services-ready`.
 * - Logs each key in `ServiceKeys` as `<Key>=null|<typeof>` (including the output registry, decorations, editor, quick input, progress, test and SCM services) and the types of `WebviewViews.register`, `Markers.changeOne` and `OutputChannelRegistry.registerChannel` through `RecordDiagnostic` (tags `sky-bridge` and `cel-services`).
 * - Reports `__CEL_SERVICES__ missing on probe` when no services are exposed.
 * - After 5 s, calls `__CEL_SERVICES__.ViewRegistrySnapshot()` and logs `containers`, `views` and samples under the `view-registry` tag.
 *
 * ## Limits
 *
 * - Nothing is logged to the renderer console; the probe writes only to Mountain's dev-log.
 * - A missing `ViewRegistrySnapshot` or a throwing snapshot is reported under `view-registry` and not retried.
 * - Does nothing when `window` is undefined (SSR).
 */
import {
	ScheduleTimeout,
	SystemClock,
} from "@codeeditorland/common/Target/Function/Clock.js";
import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { OnServicesReady } from "./ServiceReadiness.js";
import {
	CelServiceKey,
	ReadCelService,
} from "./Services.Registry.js";

/** Service keys reported in the shape line. */
const ServiceKeys = [
	CelServiceKey.Statusbar,
	CelServiceKey.Commands,
	CelServiceKey.CommandService,
	CelServiceKey.CommandRegistry,
	CelServiceKey.Search,
	CelServiceKey.Views,
	CelServiceKey.ViewsService,
	CelServiceKey.Output,
	CelServiceKey.OutputService,
	CelServiceKey.OutputChannelRegistry,
	CelServiceKey.Decorations,
	CelServiceKey.DecorationsService,
	CelServiceKey.Editor,
	CelServiceKey.EditorService,
	CelServiceKey.EditorGroups,
	CelServiceKey.QuickInput,
	CelServiceKey.QuickInputService,
	CelServiceKey.Progress,
	CelServiceKey.ProgressService,
	CelServiceKey.Notification,
	CelServiceKey.Configuration,
	CelServiceKey.Terminal,
	CelServiceKey.TextFile,
	CelServiceKey.TestService,
	CelServiceKey.Tests,
	CelServiceKey.SCM,
	CelServiceKey.SCMService,
	CelServiceKey.BulkEdit,
	CelServiceKey.URI,
	CelServiceKey.TreeViewByViewID,
	CelServiceKey.Debug,
	CelServiceKey.CustomEditor,
	CelServiceKey.Emitter,
	CelServiceKey.Disposable,
	CelServiceKey.ToDisposable,
	CelServiceKey.Models,
	CelServiceKey.Languages,
	CelServiceKey.ResourceTree,
	CelServiceKey.URIIdentity,
	CelServiceKey.WebviewViews,
	CelServiceKey.Markers,
] as const;

/** Probe the services shape once services are ready. */
export default (GetServices: () => Record<string, unknown> | null): void => {
	const Probe = (): void => {
		const S = GetServices();

		if (!S) {
			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"[Sky:CEL] __CEL_SERVICES__ missing on probe",

				{
					Source: "ProbeServices.ts:114",
					Tag: "sky-bridge",
				},
			);

			RecordDiagnostic(
				DiagnosticEvent.BridgeServiceCallFailed,

				"__CEL_SERVICES__ missing on probe",

				{
					Source: "ProbeServices.ts:120",
					Tag: "cel-services",
				},
			);

			return;
		}

		const Shape = ServiceKeys.map(
			(K) => `${K}=${S[K] == null ? "null" : typeof S[K]}`,
		).join(" ");

		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:CEL] services-ready ${Shape}`,

			{
				Source: "ProbeServices.ts:129",
				Tag: "sky-bridge",
			},
		);

		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`shape ${Shape}`,

			{
				Source: "ProbeServices.ts:131",
				Tag: "cel-services",
			},
		);

		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`WebviewViews.register=${typeof (S["WebviewViews"] as any)?.register} Markers.changeOne=${typeof (S["Markers"] as any)?.changeOne} OutputChannelRegistry.registerChannel=${typeof (S["OutputChannelRegistry"] as any)?.registerChannel}`,

			{
				Source: "ProbeServices.ts:133",
				Tag: "cel-services",
			},
		);

		ScheduleTimeout(
			SystemClock,

			() => {
				try {
					const Snapshot = (S as any)?.ViewRegistrySnapshot?.();

					if (!Snapshot) {
						RecordDiagnostic(
							DiagnosticEvent.BridgeServiceCallFailed,

							"snapshot accessor missing on __CEL_SERVICES__",

							{
								Source: "ProbeServices.ts:144",
								Tag: "view-registry",
							},
						);

						return;
					}

					RecordDiagnostic(
						DiagnosticEvent.BridgeServiceCallFailed,

						`containers=${Snapshot.containers} views=${Snapshot.views} containerSample=${(Snapshot.containerSample ?? []).join(",")} viewSample=${(Snapshot.viewSample ?? []).join(",")}`,

						{
							Source: "ProbeServices.ts:153",
							Tag: "view-registry",
						},
					);
				} catch (Error) {
					RecordDiagnostic(
						DiagnosticEvent.BridgeServiceCallFailed,

						`probe failed: ${(Error as Error)?.message ?? String(Error)}`,

						{
							Source: "ProbeServices.ts:159",
							Tag: "view-registry",
						},
					);
				}
			},

			5000,
		);
	};

	if (typeof window !== "undefined") {
		if (ReadCelService()) {
			Probe();
		} else {
			OnServicesReady(() => Probe());
		}
	}
};
