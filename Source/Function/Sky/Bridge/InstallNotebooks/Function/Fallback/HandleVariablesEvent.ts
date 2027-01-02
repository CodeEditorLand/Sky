/**
 * # Sky/Source/Function/Sky/Bridge/InstallNotebooks/Function/Fallback/HandleVariablesEvent.ts: handles the fallback `cel:notebook:variables` DOM event through Mountain and publishes the variables result
 *
 * @module Bridge/InstallNotebooks/Function/Fallback/HandleVariablesEvent
 */

import { MintRequestID } from "@codeeditorland/common/Target/Function/Identity.js";

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import DispatchDOM from "../Bridge/DispatchDOM.js";

import InvokeMountain from "../Bridge/InvokeMountain.js";

/** Handles the fallback `cel:notebook:variables` DOM event. */
const HandleVariablesEvent = (Event: Event): void => {
	try {
		const Detail = (Event as CustomEvent).detail as any;

		const Handle = Detail?.handle ?? Detail?.kernelHandle;

		const NotebookURI = Detail?.uri ?? Detail?.notebookURI;

		if (
			Handle === undefined ||
			Handle === null ||
			Handle === "" ||
			!NotebookURI
		) {
			return;
		}

		const RequestID =
			typeof Detail?.requestId === "string" &&
			Detail.requestId.length > 0
				? Detail.requestId
				: `sky-notebook-variables-${MintRequestID()}`;

		void InvokeMountain("sky:notebook:provideVariables", [
			Handle,

			RequestID,

			NotebookURI,

			Detail?.parentId ?? null,

			Detail?.kind === "indexed" ? "indexed" : "named",

			typeof Detail?.start === "number" ? Detail.start : 0,
		]).then((Result) => {
			DispatchDOM("cel:notebook:variables-result", {
				handle: Handle,

				notebookURI: NotebookURI,

				requestId: RequestID,

				variables: Array.isArray(Result)
					? Result
					: Array.isArray(Result?.value)
						? Result.value
						: [],
			});
		});
	} catch (Caught) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Notebooks] cel:notebook:variables handler failed: ${Caught instanceof Error ? Caught.message : String(Caught)}`,

			{
				Source: "InstallNotebooks.ts:OnVariables",
				Tag: "sky-bridge",
			},
		);
	}
};

export default HandleVariablesEvent;

