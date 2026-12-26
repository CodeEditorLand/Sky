/**
 * # Sky/Source/Function/Sky/Bridge/Correlation/Function/CorrelateInvoke.ts: wraps an invoke so every request carries a correlation id.
 *
 * @module Bridge/Correlation/Function/CorrelateInvoke
 */

import type InvokeLike from "../Type/InvokeLike.js";

import RequestCommand from "../Value/RequestCommand.js";

import NextCorrelationID from "./NextCorrelationID.js";

/**
 * Wrap a Tauri `invoke` so every `MountainIPCInvoke` call carries a correlation
 * id. One wrap covers every bridge module, because `Bridge.ts` hands this same
 * function to all of them as `Invoke`.
 *
 * An id already present in the arguments is left alone: a caller that minted
 * one (to cancel it later) keeps ownership of it. Non-Mountain commands
 * (`RenderDevLog`, `ResolveUIRequest`, ...) pass through untouched.
 */
export default (Base: InvokeLike): InvokeLike => {

	return async <T>(
		Command: string,

		Args?: Record<string, unknown>,

		Options?: unknown,
	): Promise<T> => {
		if (Command !== RequestCommand) {
			return Base<T>(Command, Args, Options);
		}

		const Existing = Args?.["correlationId"];

		if (typeof Existing === "string" && Existing.length > 0) {
			return Base<T>(Command, Args, Options);
		}

		return Base<T>(
			Command,

			{ ...(Args ?? {}), correlationId: NextCorrelationID() },

			Options,
		);
	};
};
