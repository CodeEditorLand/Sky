/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/ExtHost/RegisterExtHostTesting.ts: registers the workbench ext-host testing controller that relays follow-up and related-test callbacks to Cocoon
 *
 * @module Bridge/InstallTests/Function/ExtHost/RegisterExtHostTesting
 */

import RecordDiagnostic, {
	DiagnosticEvent,
} from "@codeeditorland/common/Target/Function/RecordDiagnostic.js";

import { SkyTestingAdapter } from "../../../../../../Generated/Bridge/SkyBridgeAdapters/Testing.js";

import CocoonRequestStrict from "../Bridge/CocoonRequestStrict.js";

import CocoonNotify from "../Bridge/CocoonNotify.js";

import TestsBridgeState from "../../Value/TestsBridgeState.js";

/**
 * Register the workbench ext-host testing controller (`ITestService.registerExtHost`)
 * so follow-up pulls and related-test lookups relay to the Cocoon
 * `ExtHostTesting$*` routes instead of no-oping.
 */
const RegisterExtHostTesting = (Svc: any): void => {
	if (SkyTestingAdapter.NativeExtensionHostOwns()) return;

	if (
		TestsBridgeState.ExtHostTestingRegistration ||
		!Svc ||
		typeof Svc.registerExtHost !== "function"
	) {
		return;
	}

	try {
		TestsBridgeState.ExtHostTestingRegistration = Svc.registerExtHost({
			disposeTestFollowups: (IDs: number[]) => {
				CocoonNotify("ExtHostTesting$disposeTestFollowups", [
					Array.isArray(IDs) ? IDs : [],
				]);
			},

			executeTestFollowup: async (ID: number) => {
				const Outcome = await CocoonRequestStrict(
					"ExtHostTesting$executeTestFollowup",

					[ID],
				);

				if (!Outcome.ok) {
					throw new Error(
						`[Sky:Tests] executeTestFollowup failed: ${Outcome.error}`,
					);
				}
			},

			getTestsRelatedToCode: async (
				URI: any,

				Position: any,

				_Token: unknown,
			) => {
				const Outcome = await CocoonRequestStrict(
					"ExtHostTesting$getTestsRelatedToCode",

					[
						URI && typeof URI.toJSON === "function"
							? URI.toJSON()
							: URI,

						Position && typeof Position === "object"
							? {
									column:
										Number(
											(Position as any).column ??
												(Position as any).character ??
												1,
										) || 1,

									lineNumber:
										Number(
											(Position as any).lineNumber ??
												(Position as any).line ??
												1,
										) || 1,
								}
							: { column: 1, lineNumber: 1 },
					],
				);

				if (!Outcome.ok) {
					throw new Error(
						`[Sky:Tests] getTestsRelatedToCode failed: ${Outcome.error}`,
					);
				}

				return Array.isArray(Outcome.value)
					? Outcome.value.filter(
							(Each: any) => typeof Each === "string",
						)
					: [];
			},

			provideTestFollowups: async (Req: any, _Token: unknown) => {
				const Outcome = await CocoonRequestStrict(
					"ExtHostTesting$provideTestFollowups",

					[Req ?? {}],
				);

				if (!Outcome.ok) {
					throw new Error(
						`[Sky:Tests] provideTestFollowups failed: ${Outcome.error}`,
					);
				}

				if (!Array.isArray(Outcome.value)) return [];

				return Outcome.value
					.map((Each: any) => ({
						id: Number(Each?.id),

						title: String(Each?.title ?? ""),
					}))
					.filter((Each: any) => Number.isFinite(Each.id));
			},
		});
	} catch (Error) {
		RecordDiagnostic(
			DiagnosticEvent.BridgeServiceCallFailed,

			`[Sky:Tests] registerExtHost failed: ${String(Error)}`,

			{
				Source: "InstallTests.ts:1190",
				Tag: "sky-bridge",
			},
		);
	}
};

export default RegisterExtHostTesting;
