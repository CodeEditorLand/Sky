/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Fallback/HandleKernelSourceActionsEvent.ts: handles the fallback `cel:notebook:kernel-source-actions` DOM event through Mountain and publishes the result
 *
 * @module Bridge/InstallNotebooks/Function/Fallback/HandleKernelSourceActionsEvent
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import DispatchDOM from "../Bridge/DispatchDOM.js";

import InvokeMountain from "../Bridge/InvokeMountain.js";

/** Handles the fallback `cel:notebook:kernel-source-actions` DOM event. */
const HandleKernelSourceActionsEvent = (Event: Event): void => {
	try {
		const Detail = (Event as CustomEvent).detail as any;

		const Handle =
			Detail?.handle ?? Detail?.providerHandle ?? Detail;

		if (Handle === undefined || Handle === null || Handle === "") {
			return;
		}

		void InvokeMountain(
			"sky:notebook:provideKernelSourceActions",

			[Handle],
		).then((Result) => {
			DispatchDOM("cel:notebook:kernel-source-actions-result", {
				actions: Array.isArray(Result)
					? Result
					: Array.isArray(Result?.value)
						? Result.value
						: [],

				handle: Handle,
			});
		});
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] cel:notebook:kernel-source-actions handler failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:OnKernelSourceActions",
				Tag: "sky-bridge",
			},
		);
	}
};

export default HandleKernelSourceActionsEvent;

