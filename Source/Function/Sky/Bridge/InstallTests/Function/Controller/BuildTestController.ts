/**
 * # Sky/Source/Function/Sky/Bridge/InstallTests/Function/Controller/BuildTestController.ts: builds the minimal `ITestController` adapter that forwards run, refresh, profile and lookup calls to Cocoon
 *
 * @module Bridge/InstallTests/Function/Controller/BuildTestController
 */

import CocoonRequest from "../Bridge/CocoonRequest.js";

import MountainRequest from "../Bridge/MountainRequest.js";

import ReviveURI from "../Revive/ReviveURI.js";

import ReviveRange from "../Revive/ReviveRange.js";

import MakeMutableObservable from "./MakeMutableObservable.js";

/**
 * Build the minimal `ITestController` surface the workbench Testing panel
 * needs to list a controller. Test discovery and run execution stay in
 * Cocoon; this adapter intentionally exposes no items and no run profiles.
 */
const BuildTestController = (
	ID: string,

	Label: string,

	Capabilities?: number,
) => {
	const CapabilitiesObservable = MakeMutableObservable(
		typeof Capabilities === "number" && Number.isFinite(Capabilities)
			? Capabilities
			: 2 /* Refresh */ | 4 /* CodeRelatedToTest */,
	);

	const LabelObservable = MakeMutableObservable(Label || ID);

	return {
		capabilities: CapabilitiesObservable,

		capabilitiesObservable: CapabilitiesObservable,

		configureRunProfile: async (ProfileID: string) => {
			await CocoonRequest("test.configureRunProfile", {
				controllerID: ID,

				profileID: ProfileID,
			});
		},

		expandTest: async (TestID: string, Levels: number) => {
			await CocoonRequest("test.expandTest", {
				levels: Number.isFinite(Levels) ? Levels : -1,

				testID: TestID,
			});
		},

		getRelatedCode: async (TestID: string, _Token: unknown) => {
			const Result = await CocoonRequest("test.getRelatedCode", {
				testID: TestID,
			});

			return (Array.isArray(Result) ? Result : [])
				.map((Location: any) => ({
					range: Location?.range
						? ReviveRange(Location.range)
						: undefined,

					uri: ReviveURI(Location?.uri),
				}))
				.filter((Location: any) => !!Location.uri);
		},

		id: ID,

		label: LabelObservable,

		labelObservable: LabelObservable,

		refreshTests: async (_Token: unknown) => {
			// No Tauri invoke (or the command is unavailable): fall back to the
			// direct Cocoon reverse route, which still invokes the ext host's
			// `$refreshTests` even though Mountain's reverse state is not updated.
			if (
				(await MountainRequest("sky:test:refresh", {
					controllerID: ID,
				})) === undefined
			) {
				await CocoonRequest("test.refreshTests", {
					controllerID: ID,
				});
			}
		},

		runTests: async (Requests: unknown, Token: unknown) => {
			const Reqs = Array.isArray(Requests) ? Requests : [];

			const Result = await CocoonRequest(
				"test.runTests",

				{
					requests: Reqs,
				},

				Token,
			);

			return Array.isArray(Result)
				? Result
				: Reqs.map(() => ({}) as { error?: string });
		},

		startContinuousRun: async (Requests: unknown, Token: unknown) => {
			const Reqs = Array.isArray(Requests) ? Requests : [];

			const Result = await CocoonRequest(
				"test.startContinuousRun",

				{
					requests: Reqs,
				},

				Token,
			);

			return Array.isArray(Result)
				? Result
				: Reqs.map(() => ({}) as { error?: string });
		},

		syncTests: async () => {
			await CocoonRequest("test.syncTests", { controllerID: ID });
		},
	};
};

export default BuildTestController;
