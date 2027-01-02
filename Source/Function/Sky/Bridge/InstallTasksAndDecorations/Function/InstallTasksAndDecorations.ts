/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/InstallTasksAndDecorations.ts: installs the workbench task service bootstrap, decoration provider and decoration/output-channel handlers.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/InstallTasksAndDecorations
 */

import { SkyDecorationsAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/Decorations.js";

import InstallTaskService from "../../InstallTaskService.js";

import type InstallTasksAndDecorationsDependencies from "../Type/InstallTasksAndDecorationsDependencies.js";

import CreateDecorationRuntime from "./CreateDecorationRuntime.js";

import TryRegisterDecorationsProvider from "./Decoration/TryRegisterDecorationsProvider.js";

import RegisterOutputChannelRelays from "./Output/RegisterOutputChannelRelays.js";

import RegisterDecorationChannels from "./Register/RegisterDecorationChannels.js";

/** Register the task, decoration and output-channel relays. */
export default async (
	Dependencies: InstallTasksAndDecorationsDependencies,
): Promise<void> => {
	const { Register } = Dependencies;

	/**
	 * Stock renderer `MainThreadEditors` / `MainThreadDecorations` already
	 * receives the raw ext-host decoration frames (`$registerTextEditorDecorationType`,
	 * `$removeTextEditorDecorationType`, `$trySetDecorations` and the file
	 * decoration provider calls) when native RPC is active. Keep the bridge's
	 * DOM relays, but do not register a second decoration type or a second
	 * `IDecorationsService` provider on the same workbench services. The
	 * yield decision is the generated `SkyDecorationsAdapter` policy
	 * consequence of the ownership rows, not a hand constant.
	 */
	const NativeExtensionHostOwnsDecorations =
		SkyDecorationsAdapter.NativeExtensionHostOwns();

	// ---- Workbench task service bootstrap ----
	//
	// The workbench `ITaskService` is real but never receives the ext host's
	// `$registerTaskSystem` / `$registerSupportedExecutions` calls (Mountain
	// stores them without forwarding), and its `_runTaskCommand` no-ops until
	// `_tasksReconnected` flips. Install the bootstrap before anything else so
	// `Tasks: Run Task` opens its picker and JSON tasks are considered supported.
	await InstallTaskService({ Register });

	// ---- File decorations ----
	//
	// Extensions register file decoration providers through
	// `ExtHostDecorations.registerFileDecorationProvider`; Cocoon captures the
	// provider handles in `Protocol/Relay` and `decorations.provide` fans a
	// batch out to them. Registering one workbench provider here makes the
	// Explorer, tabs and breadcrumbs ask for decorations and paint badges,
	// colours and tooltips.
	const Runtime = CreateDecorationRuntime(NativeExtensionHostOwnsDecorations);

	TryRegisterDecorationsProvider(Runtime, 0);

	await RegisterDecorationChannels(Register, Runtime);

	await RegisterOutputChannelRelays(Register);
};
