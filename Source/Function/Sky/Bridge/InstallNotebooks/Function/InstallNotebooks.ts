/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/InstallNotebooks.ts: registers the notebook lifecycle channels, the workbench-service binding and the non-native fallback DOM, renderer-messaging and model bridges
 *
 * @module Bridge/InstallNotebooks/Function/InstallNotebooks
 */

import { IsNativeExtensionHostRPC } from "../../NativeExtensionHostRPC.js";

import { OnServicesReady } from "../../ServiceReadiness.js";

import type InstallNotebooksDependencies from "../Type/InstallNotebooksDependencies.js";

import ResetNotebooksSession from "./ResetNotebooksSession.js";

import RegisterNotebookChannels from "./Register/RegisterNotebookChannels.js";

import RebindOpenedNotebooks from "./Handler/RebindOpenedNotebooks.js";

import RegisterFallbackListeners from "./Fallback/RegisterFallbackListeners.js";

import RegisterRendererMessaging from "./Fallback/RegisterRendererMessaging.js";

import BindNotebookModels from "./Model/BindNotebookModels.js";

/**
 * Register the notebook lifecycle channels, the workbench-service binding and
 * the non-native fallback DOM/save/pull/message bridges.
 */
export default async (
	Dependencies: InstallNotebooksDependencies,
): Promise<void> => {
	const { Register, RegisterCleanup } = Dependencies;

	/** Stock `MainThreadNotebook*` owns every ext-host notebook flow under native RPC. */
	const NativeExtensionHostOwnsNotebooks = IsNativeExtensionHostRPC();

	const Cleanup = (): void => ResetNotebooksSession();

	if (typeof RegisterCleanup === "function") {
		RegisterCleanup(Cleanup);
	} else if (
		typeof window !== "undefined" &&
		typeof window.addEventListener === "function"
	) {
		window.addEventListener("pagehide", Cleanup, { once: true });
	}

	await RegisterNotebookChannels(Register, NativeExtensionHostOwnsNotebooks);

	// Re-bind opened notebooks when the workbench services appear late: the
	// `sky://notebook/opened` event can arrive before `__CEL_SERVICES__` is
	// populated, so the editor property listeners are attached here too.
	OnServicesReady(
		() => {
			RebindOpenedNotebooks(NativeExtensionHostOwnsNotebooks);
		},

		{ Once: false },
	);

	if (NativeExtensionHostOwnsNotebooks) return;

	// ===== Non-native fallback: Mountain/Sky own the ext-host notebook relay =====

	RegisterFallbackListeners();

	RegisterRendererMessaging();

	// Attach the workbench notebook model listeners so cell edits, moves,
	// language/mime/metadata changes and output events reach the ext host.
	BindNotebookModels();
};

