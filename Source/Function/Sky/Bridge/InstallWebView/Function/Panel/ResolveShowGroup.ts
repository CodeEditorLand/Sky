/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/Panel/ResolveShowGroup.ts: resolves Mountain's 0-based editor group column to a workbench group id.
 *
 * @module Bridge/InstallWebView/Function/Panel/ResolveShowGroup
 */

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";

/**
 * Resolves Mountain's 0-based `EditorGroupColumn` (`viewColumn` on the
 * create/reveal payloads) to a workbench group id. `-2` is `SIDE_GROUP`;
 * `-1`/absent is the active group.
 */
export default (ViewColumn: unknown): unknown => {
	if (typeof ViewColumn !== "number" || !Number.isFinite(ViewColumn)) {
		return undefined;
	}

	if (ViewColumn === -2) return -2;

	if (ViewColumn < 0) return undefined;

	const EditorGroups: any = ReadCelService<any>(CelServiceKey.EditorGroups);

	let Groups: any[] = [];

	try {
		Groups =
			typeof EditorGroups?.getGroups === "function"
				? (EditorGroups.getGroups(2) ?? [])
				: Array.isArray(EditorGroups?.groups)
					? EditorGroups.groups
					: [];
	} catch {
		Groups = [];
	}

	return Groups[Math.trunc(ViewColumn)]?.id;
};
