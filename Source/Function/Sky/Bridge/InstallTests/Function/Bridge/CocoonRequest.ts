/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Bridge/CocoonRequest.ts: sends one `cocoon:request` to the extension host through Mountain, optionally cancelling through a correlation token
 *
 * @module Bridge/InstallTests/Function/Bridge/CocoonRequest
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { HostInvoke } from "../../../../../Polyfill/Host.js";

import {
	RequestWithCorrelation,
	type CancellationTokenLike,
} from "../../../Correlation.js";

// ---- Cocoon reverse helpers ----
//
// The ext host's `MainThreadTestingShape` calls are captured by Cocoon's
// `Protocol/Relay` and queued for `test.poll`; the controller adapter below
// turns workbench run/refresh/sync requests into `cocoon:request` calls and
// applies published test diffs to the workbench `ITestService`.
const CocoonRequest = async (
	Method: string,

	Payload: unknown,

	Token?: unknown,
): Promise<any> => {
	try {
		const Call = HostInvoke();

		if (!Call) return undefined;

		// Cancellable calls mint a correlation id so a cancelled workbench
		// token emits the `Cancel` envelope for this request and rejects
		// promptly instead of leaving Mountain's handler running.
		if (Token) {
			return await RequestWithCorrelation(
				Call,

				Channel.CocoonRequest,

				[Method, Payload],

				{ Token: Token as CancellationTokenLike },
			);
		}

		return await Call("MountainIPCInvoke", {
			method: Channel.CocoonRequest,

			params: [Method, Payload],
		});
	} catch {
		return undefined;
	}
};

export default CocoonRequest;
