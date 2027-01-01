/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Function/Invoke/InvokeFeature.ts: invokes one language-feature channel with cancellation wiring.
 *
 * @module Bridge/InstallLanguageFeatures/Function/Invoke/InvokeFeature
 */

import NextRequestID from "./NextRequestID.js";

import RefreshMetadataThrottled from "../Metadata/RefreshMetadataThrottled.js";

import type LanguageFeatureRuntime from "../../Type/LanguageFeatureRuntime.js";

/** Invoke one language-feature channel with cancellation wiring. */
export default async (
	Runtime: LanguageFeatureRuntime,

	Method: string,

	Payload: Record<string, unknown>,

	Token: unknown,
): Promise<any> => {
	const TokenAny = Token as any;

	if (TokenAny?.isCancellationRequested) return null;

	RefreshMetadataThrottled(Runtime);

	const RequestID = NextRequestID();

	let Subscription: any = null;

	try {
		if (typeof TokenAny?.onCancellationRequested === "function") {
			try {
				Subscription = TokenAny.onCancellationRequested(
					(): void => {
						void Runtime.Invoke("MountainIPCInvoke", {
							method: "language:cancelRequest",
							params: [{ requestId: RequestID }],
						}).catch(() => {});
					},
				);
			} catch {
				/* token shape differs - cancellation is best effort */
			}
		}

		const Response = await Runtime.Invoke("MountainIPCInvoke", {
			method: Method,
			params: [{ ...Payload, requestId: RequestID }],
		});

		if (TokenAny?.isCancellationRequested) return null;

		return Response ?? null;
	} catch {
		return null;
	} finally {
		try {
			Subscription?.dispose?.();
		} catch {
			/* listener may already be disposed */
		}
	}
};
