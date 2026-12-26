/**
 * # Sky/Test/FakeBridge/Function/CreateFakeURI.ts: builds URI-shaped objects with the workbench `URI` methods.
 *
 * @module Test/FakeBridge/Function/CreateFakeURI
 */

/** Build URI-shaped objects with the workbench `URI` methods the bridge calls. */
export default () => {

	const Build = (Components: any): any => {
		const Scheme = Components?.scheme ?? "file";

		const Authority = Components?.authority ?? "";

		const Path = Components?.path ?? "";

		const Query = Components?.query ?? "";

		const Fragment = Components?.fragment ?? "";

		return {
			authority: Authority,

			fragment: Fragment,

			fsPath: Path,

			path: Path,

			query: Query,

			scheme: Scheme,

			toJSON: () => ({
				authority: Authority,
				fragment: Fragment,
				path: Path,
				query: Query,
				scheme: Scheme,
			}),

			toString: () =>
				`${Scheme}://${Authority}${Path}${Query ? `?${Query}` : ""}${
					Fragment ? `#${Fragment}` : ""
				}`,

			with: (Change: any) => Build({ ...Components, ...Change }),
		};
	};

	return {
		file: (Path: string) =>
			Build({
				path: Path.startsWith("/") ? Path : `/${Path}`,
				scheme: "file",
			}),

		from: (Components: any) => Build(Components ?? {}),

		parse: (Text: string) => {
			const Match = /^([a-zA-Z][\w+.-]*):(?:\/\/([^/]*))?(.*)$/.exec(
				Text,
			);

			return Build({
				authority: Match?.[2] ?? "",

				path: Match?.[3] ?? Text,

				scheme: Match?.[1] ?? "file",
			});
		},

		revive: (Value: any) => Build(Value ?? {}),
	};
};
