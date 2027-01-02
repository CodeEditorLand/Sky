/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSkyBridge/Function/Installers/InstallerThunk.ts: maps one generated installer ownership row to its Sky dependency-wiring thunk.
 *
 * @module Bridge/Function/InstallSkyBridge/Function/Installers/InstallerThunk
 */

import type SkyBridgeHydratedModules from "../../Type/SkyBridgeHydratedModules.js";
import type SkyBridgeInstallSession from "../../Type/SkyBridgeInstallSession.js";
import Invoke from "../../Value/Invoke.js";
import SkyBridgeState from "../../Value/SkyBridgeState.js";
import Register from "../Channels/Register.js";
import GetServices from "../GetServices.js";
import GetWorkbench from "../GetWorkbench.js";
import ResolveUIRequest from "../ResolveUIRequest.js";

/** Maps one generated installer ownership row to its Sky dependency-wiring thunk. */
const InstallerThunk = (
	Session: SkyBridgeInstallSession,

	Modules: SkyBridgeHydratedModules,

	Name: string,
): (() => Promise<unknown>) | undefined => {
	const Registration = (
		Channel: string,

		Handler: (Payload: any) => void,
	): Promise<void> => Register(Session, Channel, Handler);

	switch (Name) {
		case "InstallEditorAndOutput":
			return async () =>
				(await import("../../../../InstallEditorAndOutput.js")).default(
					{
						BuildOpenArg: SkyBridgeState.BuildOpenArg,
						GetOrCreateChannel: SkyBridgeState.GetOrCreateChannel,
						GetWorkbench,
						Invoke,
						OutputChannels: SkyBridgeState.OutputChannels,
						Register: Registration,
						ResolveUIRequest,
					},
				);

		case "InstallStatusbar+InstallDeadChannelListeners":
			return async () => {
				const { SetOrUpdateEntry } = await (
					await import("../../../../InstallStatusbar.js")
				).default({ GetServices, Register: Registration });

				await (
					await import("../../../../InstallDeadChannelListeners.js")
				).default({
					GetServices,
					Register: Registration,
					SetOrUpdateEntry,
				});
			};

		case "InstallCommands":
			return async () => {
				await (
					await import("../../../../InstallCommands.js")
				).default({
					GetServices,
					Invoke,
					Register: Registration,
					ResolveUIRequest,
				});
			};

		case "InstallWebView":
			return async () =>
				(await import("../../../../InstallWebView.js")).default({
					ApplyHTMLToWebView: Modules.ApplyHTMLToWebView,
					Invoke,
					Register: Registration,
				});

		case "InstallTasksAndDecorations":
			return async () =>
				(
					await import("../../../../InstallTasksAndDecorations.js")
				).default({ Register: Registration });

		case "InstallTests":
			return async () =>
				(await import("../../../../InstallTests.js")).default({
					Register: Registration,
					RegisterCleanup: (Cleanup) =>
						Session.Cleanups.push(Cleanup),
				});

		case "InstallProgressTerminalWorkSpace":
			return async () =>
				(
					await import("../../../../InstallProgressTerminalWorkSpace.js")
				).default({
					DismissProgress: Modules.DismissProgress,
					GetWorkbench,
					Register: Registration,
					ShowProgress: Modules.ShowProgress,
					UpdateProgress: Modules.UpdateProgress,
				});

		case "InstallSimpleRelays":
			return async () =>
				(await import("../../../../InstallSimpleRelays.js")).default({
					Register: Registration,
				});

		case "InstallLanguageTokenization":
			return async () =>
				(
					await import("../../../../InstallLanguageTokenization.js")
				).default({ Register: Registration, ResolveUIRequest });

		case "InstallDiagnostics":
			return async () =>
				(await import("../../../../InstallDiagnostics.js")).default({
					GetServices,
					Invoke,
					Register: Registration,
				});

		case "InstallBootMarks":
			return async () =>
				(await import("../../../../InstallBootMarks.js")).default({
					Invoke,
					Register: Registration,
				});

		case "InstallTreeView":
			return async () => {
				if (typeof document === "undefined") return;

				await (
					await import("../../../../InstallTreeView.js")
				).default({ GetServices, Invoke });
			};

		case "InstallDebug":
			return async () =>
				(await import("../../../../InstallDebug.js")).default({
					Claim: (Channel: string) =>
						Session.DescriptorBridge.Claim(Channel),
					GetServices,
					Register: Registration,
				});

		case "InstallEditorOperations":
			return async () =>
				(
					await import("../../../../InstallEditorOperations.js")
				).default({ GetServices, Invoke, Register: Registration });

		case "InstallUIRequests":
			return async () =>
				(await import("../../../../InstallUIRequests.js")).default({
					Register: Registration,
					ResolveUIRequest,
					ShowNotification: Modules.ShowNotification,
				});

		case "InstallComments":
			return async () =>
				(await import("../../../../InstallComments.js")).default({
					Register: Registration,
					RegisterCleanup: (Cleanup) =>
						Session.Cleanups.push(Cleanup),
				});

		case "InstallNotebooks":
			return async () =>
				(await import("../../../../InstallNotebooks.js")).default({
					Register: Registration,
					RegisterCleanup: (Cleanup) =>
						Session.Cleanups.push(Cleanup),
				});

		case "InstallAccessibility":
			return async () =>
				(await import("../../../../InstallAccessibility.js")).default({
					RegisterCleanup: (Cleanup) =>
						Session.Cleanups.push(Cleanup),
				});

		case "InstallFanOut":
			return async () =>
				(await import("../../../../InstallFanOut.js")).default({
					Channels: Session.DescriptorBridge.UnclaimedSkyChannels(),
					Register: Registration,
					Tracking: {
						HasConsumer: (DOMEvent: string) =>
							SkyBridgeState.CelConsumers.has(DOMEvent),
						Log: (DOMEvent: string, HasConsumer: boolean) =>
							SkyBridgeState.CelDispatchLog(
								DOMEvent,
								HasConsumer,
							),
					},
				});

		default:
			return undefined;
	}
};

export default InstallerThunk;
