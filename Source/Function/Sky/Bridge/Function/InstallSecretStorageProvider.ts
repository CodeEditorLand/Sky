/**
 * # Sky/Source/Function/Sky/Bridge/Function/InstallSecretStorageProvider: installs the native workbench secret provider.
 *
 * @module Bridge/Function/InstallSecretStorageProvider
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import type RendererBridge from "../Interface/RendererBridge.js";
import SecretStorageProviderGlobal from "../Value/SecretStorageProviderGlobal.js";

/** One `secrets:workbench` call through the installed host seam. */
const Call = <T>(Host: RendererBridge, Params: unknown[]): Promise<T> =>
	Host.Invoke<T>("MountainIPCInvoke", {
		method: Channel.SecretsWorkbench,
		params: Params,
	});

/**
 * Installs the workbench `ISecretStorageProvider` over the one
 * `secrets:workbench` channel: the Mountain handler delegates every operation
 * to the OS keyring owner (`Common::Secret::Provider::SecretProviderTrait`) under the
 * workbench namespace. The provider never logs or echoes a secret value.
 *
 * - `get`: resolves the stored string or `undefined` when absent.
 * - `set` / `delete`: resolve when the keyring owner completes.
 * - `keys`: resolves the workbench secret key strings.
 * - `type`: `persisted`, because the keyring survives restart.
 *
 * A host refusal rejects the call; no web-storage fallback exists.
 */
export default function InstallSecretStorageProvider(
	Host: RendererBridge,
): void {
	const Provider = {
		delete: async (Key: string): Promise<void> => {
			await Call<unknown>(Host, ["delete", Key]);
		},

		get: async (Key: string): Promise<string | undefined> => {
			const Result = await Call<string | null>(Host, ["get", Key]);

			return Result === null ? undefined : Result;
		},

		keys: async (): Promise<string[]> => {
			const Result = await Call<unknown>(Host, ["keys"]);

			return Array.isArray(Result)
				? Result.filter(
						(Each): Each is string => typeof Each === "string",
					)
				: [];
		},

		set: async (Key: string, Value: string): Promise<void> => {
			await Call<unknown>(Host, ["set", Key, Value]);
		},

		type: "persisted",
	};

	(globalThis as Record<string, unknown>)[SecretStorageProviderGlobal] =
		Provider;
}
