/**
 * # Element/Sky/Source/Function/Sky/Bridge/ProbeServices.ts: one-shot diagnostic probe of the `__CEL_SERVICES__` shape.
 *
 * ## Contract
 *
 * - `ProbeServices(<GetServices>) -> void`: runs immediately when `window.__CEL_SERVICES__` exists, otherwise waits once for `cel:services-ready`.
 * - Logs each key in `ServiceKeys` as `<Key>=null|<typeof>` (including the output registry, decorations, editor, quick input, progress, test and SCM services) and the types of `WebviewViews.register`, `Markers.changeOne` and `OutputChannelRegistry.registerChannel` through `ToMountain` (tags `sky-bridge` and `cel-services`).
 * - Reports `__CEL_SERVICES__ missing on probe` when no services are exposed.
 * - After 5 s, calls `__CEL_SERVICES__.ViewRegistrySnapshot()` and logs `containers`, `views` and samples under the `view-registry` tag.
 *
 * ## Limits
 *
 * - Nothing is logged to the renderer console; the probe writes only to Mountain's dev-log.
 * - A missing `ViewRegistrySnapshot` or a throwing snapshot is reported under `view-registry` and not retried.
 * - Does nothing when `window` is undefined (SSR).
 */
import { ReadCelService } from "./Services.Registry.js";

import ToMountain from "./Diagnostic.js";

import { OnServicesReady } from "./ServiceReadiness.js";

/** Service keys reported in the shape line. */
const ServiceKeys = [
	"Statusbar",

	"Commands",

	"CommandService",

	"CommandRegistry",

	"Search",

	"Views",

	"ViewsService",

	"Output",

	"OutputService",

	"OutputChannelRegistry",

	"Decorations",

	"DecorationsService",

	"Editor",

	"EditorService",

	"EditorGroups",

	"QuickInput",

	"QuickInputService",

	"Progress",

	"ProgressService",

	"Notification",

	"Configuration",

	"Terminal",

	"TextFile",

	"TestService",

	"Tests",

	"SCM",

	"SCMService",

	"BulkEdit",

	"URI",

	"TreeViewByViewID",

	"Debug",

	"CustomEditor",

	"Emitter",

	"Disposable",

	"ToDisposable",

	"Models",

	"Languages",

	"ResourceTree",

	"UriIdentity",

	"WebviewViews",

	"Markers",
] as const;

/** Probe the services shape once services are ready. */
export default (GetServices: () => Record<string, unknown> | null): void => {
	const Probe = (): void => {
		const S = GetServices();

		if (!S) {
			ToMountain(
				"sky-bridge",

				"[Sky:CEL] __CEL_SERVICES__ missing on probe",
			);

			ToMountain("cel-services", "__CEL_SERVICES__ missing on probe");

			return;
		}

		const Shape = ServiceKeys.map(
			(K) => `${K}=${S[K] == null ? "null" : typeof S[K]}`,
		).join(" ");

		ToMountain("sky-bridge", `[Sky:CEL] services-ready ${Shape}`);

		ToMountain("cel-services", `shape ${Shape}`);

		ToMountain(
			"cel-services",

			`WebviewViews.register=${typeof (S["WebviewViews"] as any)?.register} Markers.changeOne=${typeof (S["Markers"] as any)?.changeOne} OutputChannelRegistry.registerChannel=${typeof (S["OutputChannelRegistry"] as any)?.registerChannel}`,
		);

		setTimeout(() => {
			try {
				const Snapshot = (S as any)?.ViewRegistrySnapshot?.();

				if (!Snapshot) {
					ToMountain(
						"view-registry",

						"snapshot accessor missing on __CEL_SERVICES__",
					);

					return;
				}

				ToMountain(
					"view-registry",

					`containers=${Snapshot.containers} views=${Snapshot.views} containerSample=${(Snapshot.containerSample ?? []).join(",")} viewSample=${(Snapshot.viewSample ?? []).join(",")}`,
				);
			} catch (Error) {
				ToMountain(
					"view-registry",

					`probe failed: ${(Error as Error)?.message ?? String(Error)}`,
				);
			}
		}, 5000);
	};

	if (typeof window !== "undefined") {
		if (ReadCelService()) {
			Probe();
		} else {
			OnServicesReady(() => Probe());
		}
	}
};
