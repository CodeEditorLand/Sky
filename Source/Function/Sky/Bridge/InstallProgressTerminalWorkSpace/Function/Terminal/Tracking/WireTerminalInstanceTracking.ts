/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Tracking/WireTerminalInstanceTracking.ts: subscribes to terminal instance events for extension-PTY forwarding; swallows every error.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Tracking/WireTerminalInstanceTracking
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";

import { CelServiceKey, ReadCelService } from "../../../../Services.Registry.js";

import type TerminalServiceLike from "../../../Type/TerminalServiceLike.js";

import type TerminalInstanceLike from "../../../Type/TerminalInstanceLike.js";

import HostIDOfInstance from "../Instance/HostIDOfInstance.js";

import FlushPendingOutput from "../Output/FlushPendingOutput.js";

import RefreshTerminalProviders from "../../Provider/Refresh/RefreshTerminalProviders.js";

import CocoonNotify from "../../Bridge/CocoonNotify.js";

/** Subscribe to terminal instance events for extension-PTY forwarding; swallows every error. */
export default (Runtime: ProgressTerminalWorkSpaceRuntime): void => {
	// Stock `MainThreadTerminalService` forwards instance input, dimensions,
	// title, shell type and selection on the native path; Sky's reverse
	// notifications here are fallback only.
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	try {
		const TerminalSvc = ReadCelService(CelServiceKey.Terminal) as
			TerminalServiceLike | undefined;

		if (!TerminalSvc) return;

		const Wired = new globalThis.WeakSet<object>();

		const IsExtensionInstance = (
			Instance: TerminalInstanceLike,
		): boolean =>
			Instance.shellLaunchConfig?.isExtensionCustomPtyTerminal ===
				true ||
			typeof Instance.shellLaunchConfig?.extHostTerminalId ===
				"string";

		const WireInstance = (Instance: TerminalInstanceLike): void => {
			try {
				if (!Instance || typeof Instance !== "object") return;

				if (Wired.has(Instance)) return;

				Wired.add(Instance);

				// Resolve the host id at event time: the workbench may fire
				// `onDidChangeInstances` before the bridge has mapped the
				// instance's workbench id to Mountain's host terminal id.
				const ID = (): number => HostIDOfInstance(Runtime, Instance);

				const InitialID = ID();

				if (!Number.isFinite(InitialID) || InitialID <= 0) return;

				FlushPendingOutput(Runtime, InitialID);

				const IsExtension = (): boolean =>
					Runtime.ExtensionTerminalIDs.has(ID()) ||
					IsExtensionInstance(Instance);

				const UsesCustomPTY = (): boolean =>
					Instance.shellLaunchConfig?.customPtyImplementation !==
					undefined;

				Instance.onDidInputData?.((Data: string) => {
					try {
						if (
							IsExtension() &&
							UsesCustomPTY() &&
							!Runtime.BridgeCreatedInstances.has(Instance)
						) {
							CocoonNotify("$acceptProcessInput", {
								data:
									typeof Data === "string"
										? Data
										: String(Data ?? ""),
								id: ID(),
							});
						}
					} catch {
						/* swallow */
					}
				});

				Instance.onDimensionsChanged?.(() => {
					try {
						const Cols =
							typeof Instance.cols === "number"
								? Instance.cols
								: 0;

						const Rows =
							typeof Instance.rows === "number"
								? Instance.rows
								: 0;

						if (Cols <= 0 || Rows <= 0) return;

						CocoonNotify("$acceptTerminalDimensions", {
							cols: Cols,
							id: ID(),
							rows: Rows,
						});

						if (IsExtension() && UsesCustomPTY()) {
							CocoonNotify("$acceptProcessResize", {
								cols: Cols,
								id: ID(),
								rows: Rows,
							});
						}
					} catch {
						/* swallow */
					}
				});

				Instance.onMaximumDimensionsChanged?.(() => {
					try {
						const Cols =
							typeof Instance.maxCols === "number"
								? Instance.maxCols
								: 0;

						const Rows =
							typeof Instance.maxRows === "number"
								? Instance.maxRows
								: 0;

						if (Cols <= 0 || Rows <= 0) return;

						CocoonNotify(
							"$acceptTerminalMaximumDimensions",

							{ cols: Cols, id: ID(), rows: Rows },
						);
					} catch {
						/* swallow */
					}
				});

				Instance.onTitleChanged?.(() => {
					try {
						if (
							IsExtension() &&
							typeof Instance.title === "string"
						) {
							CocoonNotify(
								"$acceptTerminalTitleChange",

								{ id: ID(), name: Instance.title },
							);
						}
					} catch {
						/* swallow */
					}
				});

				Instance.onDidChangeShellType?.(() => {
					try {
						if (
							IsExtension() &&
							typeof Instance.shellType === "string"
						) {
							CocoonNotify(
								"$acceptTerminalShellType",

								{
									id: ID(),
									shellType: Instance.shellType,
								},
							);
						}
					} catch {
						/* swallow */
					}
				});
			} catch {
				/* swallow */
			}
		};

		const WireAll = (): void => {
			try {
				for (const Instance of Array.isArray(TerminalSvc.instances)
					? TerminalSvc.instances
					: []) {
					WireInstance(Instance);
				}

				for (const HostID of [...Runtime.HostInstances.keys()]) {
					FlushPendingOutput(Runtime, HostID);
				}

				void RefreshTerminalProviders(Runtime);
			} catch {
				/* swallow */
			}
		};

		TerminalSvc.onDidChangeInstances?.(() => WireAll());

		TerminalSvc.onAnyInstanceSelectionChange?.((Instance) => {
			try {
				const ID =
					typeof Instance?.instanceId === "number"
						? (Runtime.HostIDByInstanceID.get(Instance.instanceId) ??
							Instance.instanceId)
						: null;

				if (ID === null) return;

				CocoonNotify("$acceptTerminalSelection", {
					id: ID,
					selection:
						typeof Instance.selection === "string"
							? Instance.selection
							: undefined,
				});
			} catch {
				/* swallow */
			}
		});

		WireAll();
	} catch {
		/* swallow - ITerminalService may not be populated yet */
	}
};
