/**
 * # Sky/Source/Function/Sky/Bridge/InstallTasksAndDecorations/Function/Decoration/FlushDecorations.ts: flushes one pending file-decoration batch through `cocoon:request` `decorations.provide`.
 *
 * @module Bridge/InstallTasksAndDecorations/Function/Decoration/FlushDecorations
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import { HostInvoke } from "../../../../../Polyfill/Host.js";

import type DecorationRuntime from "../../Type/DecorationRuntime.js";

import DecodeDecoration from "./DecodeDecoration.js";

import SerializeURI from "./SerializeURI.js";

/** Flush the pending decoration requests and resolve every waiter with the decoded reply. */
const FlushDecorations = (Runtime: DecorationRuntime): void => {
	Runtime.FlushTimer = undefined;

	if (Runtime.Batch.length === 0) return;

	const Batch = Runtime.Batch.splice(0);

	void (async () => {
		let Result: any;

		try {
			const Call = HostInvoke();

			if (typeof Call === "function") {
				Result = await Call("MountainIPCInvoke", {
					method: Channel.CocoonRequest,

					params: [
						"decorations.provide",

						{
							requests: Batch.map(({ ID, URI }) => ({
								id: ID,

								uri: SerializeURI(URI),
							})),
						},
					],
				});
			}
		} catch {
			Result = undefined;
		}

		for (const { ID, Resolve } of Batch) {
			try {
				Resolve(DecodeDecoration(Result?.[String(ID)]));
			} catch {
				Resolve(undefined);
			}
		}
	})();
};

export default FlushDecorations;
