/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Handler/HandleDecorationsChanged.ts: refreshes the registered decoration provider from `sky://decorations/changed`.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Handler/HandleDecorationsChanged
 */

import { ReadCelService } from "../../../Services.Registry.js";

import { ReviveURIOrValue } from "../../../URI.js";

import type { Handler } from "../../../Relay.js";

/** Refresh the registered decoration provider with the reported resources (or all). */
const HandleDecorationsChanged: Handler = (Payload: any): void => {
	try {
		const Provider: any = (globalThis as any)
			.__CEL_DECORATION_PROVIDER__;

		if (!Provider || typeof Provider.Fire !== "function") return;

		const Raw =
			Payload &&
			typeof Payload === "object" &&
			Object.prototype.hasOwnProperty.call(Payload, "resources")
				? Payload.resources
				: (Payload?.uris ??
					Payload?.URIs ??
					Payload?.Resources ??
					Payload);

		if (Raw === null || Raw === undefined) {
			Provider.Fire(undefined);

			return;
		}

		const Services: any = ReadCelService();

		Provider.Fire(
			(Array.isArray(Raw) ? Raw : [Raw])
				.map((Entry: any) => ReviveURIOrValue(Entry, Services))
				.filter(Boolean),
		);
	} catch {
		/* decoration refresh is best-effort */
	}
};

export default HandleDecorationsChanged;
