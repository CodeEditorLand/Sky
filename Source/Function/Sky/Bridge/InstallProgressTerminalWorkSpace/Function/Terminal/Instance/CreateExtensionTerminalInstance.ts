/**
 * # Sky/Source/Function/Sky/Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Instance/CreateExtensionTerminalInstance.ts: creates the workbench terminal instance for one extension terminal announced by `cel:terminal:create`.
 *
 * @module Bridge/InstallProgressTerminalWorkSpace/Function/Terminal/Instance/CreateExtensionTerminalInstance
 */

import type ProgressTerminalWorkSpaceRuntime from "../../../Type/ProgressTerminalWorkSpaceRuntime.js";

import { SkyTerminalAdapter } from "../../../../../../../Generated/Bridge/SkyBridgeAdapters/Terminal.js";

import { CelServiceKey, ReadCelService } from "../../../../Services.Registry.js";

import type TerminalServiceLike from "../../../Type/TerminalServiceLike.js";

import { OnServicesReady } from "../../../../ServiceReadiness.js";

import CreateExtensionChildProcess from "../ChildProcess/CreateExtensionChildProcess.js";

import FlushPendingOutput from "../Output/FlushPendingOutput.js";

/**
 * Creates the workbench terminal instance for one extension terminal
 * announced by `cel:terminal:create`. The workbench `MainThreadTerminalService`
 * is an ext-host shim with dead RPC, so the bridge is the consumer that
 * instantiates the terminal UI.
 */
const CreateExtensionTerminalInstance = (
	Runtime: ProgressTerminalWorkSpaceRuntime,
	HostID: number,

	ExtHostTerminalID: string | undefined,

	Name: string | undefined,

	IsExtensionPTY: boolean,
): void => {
	if (SkyTerminalAdapter.NativeExtensionHostOwns()) return;

	try {
		const TerminalSvc = ReadCelService(CelServiceKey.Terminal) as
			TerminalServiceLike | undefined;

		if (!TerminalSvc) {
			// Services may not be exposed yet; retry once the workbench
			// accessor announces them.
			OnServicesReady(() => {
				CreateExtensionTerminalInstance(
					Runtime,
					HostID,

					ExtHostTerminalID,

					Name,

					IsExtensionPTY,
				);
			});

			return;
		}

		const CreateTerminal = TerminalSvc.createTerminal;

		if (typeof CreateTerminal !== "function") return;

		const Existing = (
			Array.isArray(TerminalSvc.instances)
				? TerminalSvc.instances
				: []
		).find(
			(Instance) =>
				typeof ExtHostTerminalID === "string" &&
				Instance?.shellLaunchConfig?.extHostTerminalId ===
					ExtHostTerminalID,
		);

		if (Existing) {
			Runtime.HostInstances.set(HostID, Existing);

			if (typeof Existing.instanceId === "number") {
				Runtime.HostIDByInstanceID.set(Existing.instanceId, HostID);
			}

			FlushPendingOutput(Runtime, HostID);

			return;
		}

		const Config: Record<string, unknown> = {
			extHostTerminalId: ExtHostTerminalID,

			isExtensionOwnedTerminal: true,

			name: Name,
		};

		if (IsExtensionPTY) {
			Config["isExtensionCustomPtyTerminal"] = true;

			Config["customPtyImplementation"] = () =>
				CreateExtensionChildProcess(Runtime, HostID);
		}

		Promise.resolve(
			CreateTerminal.call(TerminalSvc, { config: Config }),
		)
			.then((Instance) => {
				if (!Instance) return;

				// The terminal exited while the instance was being created.
				if (!Runtime.ExtensionTerminalIDs.has(HostID)) {
					Instance.dispose?.();

					return;
				}

				Runtime.HostInstances.set(HostID, Instance);

				Runtime.BridgeCreatedInstances.add(Instance);

				if (typeof Instance.instanceId === "number") {
					Runtime.HostIDByInstanceID.set(Instance.instanceId, HostID);
				}

				FlushPendingOutput(Runtime, HostID);
			})
			.catch(() => {
				/* swallow - the DOM relay below still carries the create */
			});
	} catch {
		/* swallow - never break the terminal bridge */
	}
};

export default CreateExtensionTerminalInstance;
