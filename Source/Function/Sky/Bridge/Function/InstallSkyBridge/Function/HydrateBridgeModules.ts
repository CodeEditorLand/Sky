/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/HydrateBridgeModules.ts: hydrates the extracted DOM-bridge factories concurrently and wires the hydrated state.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/HydrateBridgeModules
 */

import type SkyBridgeHydratedModules from "../Type/SkyBridgeHydratedModules.js";
import SkyBridgeState from "../Value/SkyBridgeState.js";
import GetServices from "./GetServices.js";
import GetWorkbench from "./GetWorkbench.js";
import EnsureOutputChannel from "./Output/EnsureOutputChannel.js";

// Hydrate the extracted DOM-bridge factories concurrently. Progress
// returns a closure-bound bag, Notification a single function; the
// local symbol names stay identical to the pre-extraction shape so
// every downstream call site reads unchanged. `ApplyHTMLToWebView`
// is needed by `InstallWebView`; the module also stashes itself on
// `globalThis.__CEL_WEBVIEW_APPLY_HTML__` so the webview resolve
// callback (which runs later, inside the workbench) can still find it.
export default async (): Promise<SkyBridgeHydratedModules> => {
	const [Progress, ShowNotification, Build, Output, ApplyHTMLToWebView] =
		await Promise.all([
			(async () => (await import("../../../Progress.js")).default())(),

			(async () =>
				(await import("../../../Notification.js")).default(
					GetWorkbench,
				))(),

			(async () => (await import("../../../BuildOpenArg.js")).default)(),

			(async () =>
				(await import("../../../OutputChannels.js")).default)(),

			(async () =>
				(await import("../../../ApplyHTMLToWebView.js")).default)(),
		]);

	const ShowProgress = Progress.Show;

	const UpdateProgress = Progress.Update;

	const DismissProgress = Progress.Dismiss;

	SkyBridgeState.BuildOpenArg = (Source: unknown) =>
		Build(GetServices, Source);

	SkyBridgeState.OutputChannels = Output.Channels;

	// Wrap the in-memory buffer helper so creating a channel also registers
	// its descriptor with `IOutputChannelRegistry` (when exposed) and asks
	// `IOutputService` to materialise the live channel. `sky://output/append`
	// (InstallEditorAndOutput) then paints into the real Output panel.
	const BaseGetOrCreateChannel = Output.GetOrCreate;

	SkyBridgeState.GetOrCreateChannel = (ID: string, Name?: string) => {
		EnsureOutputChannel(ID, Name);

		return BaseGetOrCreateChannel(ID, Name);
	};

	return {
		ApplyHTMLToWebView,

		DismissProgress,

		ShowNotification,

		ShowProgress,

		UpdateProgress,
	};
};
