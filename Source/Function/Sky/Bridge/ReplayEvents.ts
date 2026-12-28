/**
 * # Sky/Source/Function/Sky/Bridge/ReplayEvents.ts: replays `sky://*` state emitted before Sky's listeners installed.
 *
 * ## Contract
 *
 * - Default export `(Invoke) -> Promise<void>`: invokes `MountainIPCInvoke` with `{ method: "sky:replay-events", params: [] }` and reads the returned counts.
 * - Reports the replay summary through `RenderDevLog` under tag `sky-emit`, passing both `Message`/`Tag` and `message`/`tag` keys.
 * - `MUST NOT` throw: a rejected invoke or a missing summary is caught and reported as `replay-events failed: <error>`; log delivery failures are recorded through `RecordDiagnostic` as `sky.bridge.replay-events-failed`.
 *
 * ## Limits
 *
 * - Does not re-emit anything itself; the Mountain handler iterates `runtime.ApplicationState.Feature.{TreeViews, Markers}` and re-emits each entry idempotently.
 * - Missing counts in the returned summary are printed as `0`, so an absent reply is indistinguishable from an empty replay.
 * - Does not wait for either `RenderDevLog` call to settle.
 *
 * Because: Tauri's `app.emit` is fire-and-forget, so `sky://tree-view/create` and `sky://scm/register` emitted while the Sky bundle boots are dropped unless replayed.
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "../../../../../Common/TypeScript/Function/RecordDiagnostic.js";

/** Invoke one Mountain IPC command and resolve with its reply. */
type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

/** Counts returned by the `sky:replay-events` command; each field is absent when nothing was replayed. */
interface ReplaySummary {
	treeViews?: number;

	scmProviders?: number;

	scmGroups?: number;

	scmResourceUpdates?: number;

	scmCommands?: number;

	contextKeys?: number;

	commands?: number;

	terminals?: number;

	terminalDataBytes?: number;
}

export default async (Invoke: Invoke): Promise<void> => {
	try {
		const Replay = (await Invoke("MountainIPCInvoke", {
			method: "sky:replay-events",
			params: [],
		})) as ReplaySummary | undefined;

		const Summary = `tree-views=${Replay?.treeViews ?? 0} scm=${Replay?.scmProviders ?? 0} scm-groups=${Replay?.scmGroups ?? 0} scm-resource-updates=${Replay?.scmResourceUpdates ?? 0} scm-commands=${Replay?.scmCommands ?? 0} context-keys=${Replay?.contextKeys ?? 0} commands=${Replay?.commands ?? 0} terminals=${Replay?.terminals ?? 0} terminal-bytes=${Replay?.terminalDataBytes ?? 0}`;

		// Mountain's RenderDevLog accepts both PascalCase and lowercase
		// param names depending on the dev-log build profile; pass both
		// for forward/backward compatibility across vendored versions.
		Invoke("RenderDevLog", {
			Message: `[SkyBridge] replay-events ${Summary}`,
			Tag: "sky-emit",
			message: `[SkyBridge] replay-events ${Summary}`,
			tag: "sky-emit",
		}).catch((Failure: unknown) => {
			RecordDiagnostic(
				DiagnosticEvent.BridgeReplayEventsFailed,
				"[SkyBridge] replay-events log delivery failed",
				{
					Error:
						Failure instanceof Error
							? Failure.message
							: String(Failure),
				},
			);
		});
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeReplayEventsFailed,
			`[SkyBridge] replay-events failed: ${String(Error)}`,
			{
				Error: Error instanceof Error ? Error.message : String(Error),
			},
		);
		Invoke("RenderDevLog", {
			Message: `[SkyBridge] replay-events failed: ${String(Error)}`,
			Tag: "sky-emit",
			message: `[SkyBridge] replay-events failed: ${String(Error)}`,
			tag: "sky-emit",
		}).catch((Failure: unknown) => {
			RecordDiagnostic(
				DiagnosticEvent.BridgeReplayEventsFailed,
				"[SkyBridge] replay-events log delivery failed",
				{
					Error:
						Failure instanceof Error
							? Failure.message
							: String(Failure),
				},
			);
		});
	}
};
