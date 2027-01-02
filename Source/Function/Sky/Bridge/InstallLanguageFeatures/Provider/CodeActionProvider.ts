/**
 * # Sky/Source/Function/Sky/Bridge/InstallLanguageFeatures/Provider/CodeActionProvider.ts: wildcard code-action provider with two-phase resolve.
 *
 * @module Bridge/InstallLanguageFeatures/Provider/CodeActionProvider
 */

import { SkyLanguageFeaturesAdapter } from "../../../../../Generated/Bridge/SkyBridgeAdapters/LanguageFeatures.js";
import InvokeFeature from "../Function/Invoke/InvokeFeature.js";
import ReleaseItem from "../Function/Invoke/ReleaseItem.js";
import ResolveItem from "../Function/Invoke/ResolveItem.js";
import ArrayOf from "../Function/Normalize/ArrayOf.js";
import MergeDefined from "../Function/Normalize/MergeDefined.js";
import ModelURI from "../Function/Normalize/ModelURI.js";
import RangeOrSelectionOf from "../Function/Normalize/RangeOrSelectionOf.js";
import ReviveUris from "../Function/Normalize/ReviveUris.js";
import WithHandle from "../Function/Normalize/WithHandle.js";
import type LanguageFeatureRuntime from "../Type/LanguageFeatureRuntime.js";

/** Wildcard code-action provider with two-phase resolve. */
export default (Runtime: LanguageFeatureRuntime) => ({
	provideCodeActions: async (
		Model: any,

		RangeOrSelection: any,

		Context: any,

		Token: any,
	) => {
		const URI = ModelURI(Model);

		if (!URI) return undefined;

		const Only =
			typeof Context?.only === "string"
				? Context.only
				: Context?.only?.value;

		// Forward the workbench diagnostics that triggered the
		// request plus the `only` filter and trigger kind under the
		// vanilla `languages.CodeActionContext` keys (`trigger`,
		// not `triggerKind`).
		const Diagnostics = Array.isArray(Context?.diagnostics)
			? Context.diagnostics
			: [];

		const Response = await InvokeFeature(
			Runtime,

			"language:provideCodeActions",

			{
				context: {
					diagnostics: Diagnostics,
					only: Only,
					trigger: Context?.trigger,
				},

				range: RangeOrSelectionOf(RangeOrSelection),

				uri: URI,
			},

			Token,
		);

		const Actions = ArrayOf(Response, "actions");

		if (!Response || Actions.length === 0) {
			return { actions: [], dispose: () => {} };
		}

		const ProviderHandle =
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Response) ??
			SkyLanguageFeaturesAdapter.DecodeProviderHandle(Actions[0]);

		return {
			actions: ReviveUris(
				Runtime,

				Actions.map((Action: any) =>
					WithHandle(Action, ProviderHandle),
				),
			),

			dispose: () => {
				ReleaseItem(
					Runtime,

					"language:releaseCodeActions",

					ProviderHandle,

					Response.cacheId,
				);
			},
		};
	},

	providedCodeActionKinds: [],

	resolveCodeAction: async (Action: any, Token: any) => {
		const Handle = SkyLanguageFeaturesAdapter.DecodeProviderHandle(Action);

		const ID = Action?.cacheId ?? Action?._cacheId;

		if (Handle === undefined || ID === undefined) return Action;

		const Response = await ResolveItem(
			Runtime,

			"language:resolveCodeAction",

			Handle,

			"id",

			ID,

			Token,
		);

		if (!Response) return Action;

		return MergeDefined(Action, {
			command:
				Response.command !== undefined
					? Response.command
					: Action.command,

			edit:
				Response.edit !== undefined
					? ReviveUris(Runtime, Response.edit)
					: Action.edit,
		});
	},
});
