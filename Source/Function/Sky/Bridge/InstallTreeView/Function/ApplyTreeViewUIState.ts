/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView/Function/ApplyTreeViewUIState.ts: applies Mountain tree-view UI-state channels.
 *
 * @module Bridge/InstallTreeView/Function/ApplyTreeViewUIState
 */

import SkyEvent from "@codeeditorland/wind/Target/IPC/SkyEvent.js";
import { CelServiceKey, ReadCelServiceValue } from "../../Services.Registry.js";

import type CelTreeViewDescriptor from "../Interface/CelTreeViewDescriptor.js";

import ApplyTreeViewExpanded from "./ApplyTreeViewExpanded.js";

import NormalizeTreeViewBadge from "./NormalizeTreeViewBadge.js";

import NormalizeTreeViewMessage from "./NormalizeTreeViewMessage.js";

import SetTreeViewSelection from "./SetTreeViewSelection.js";

import TreeItemHandles from "./TreeItemHandles.js";

/**
 * Apply one Mountain-emitted tree-view UI-state channel to the live workbench
 * tree view. Returns `false` when the view is not resolvable or the channel is
 * not a tree-view UI-state channel.
 */
export default (
	GetServices: () => any,

	Channel: string,

	Payload: any,
): boolean => {
	const ViewID = String(Payload?.viewId ?? Payload?.ViewID ?? "");

	if (!ViewID) return false;

	let TreeView: CelTreeViewDescriptor | null | undefined;

	try {
		TreeView = ReadCelServiceValue<any>(CelServiceKey.TreeViewByViewID, GetServices?.())?.(ViewID);
	} catch {
		return false;
	}

	if (!TreeView) return false;

	switch (Channel) {
		case SkyEvent.TreeViewSetBadge: {
			try {
				TreeView.badge = NormalizeTreeViewBadge(Payload?.badge);

				return true;
			} catch {
				return false;
			}
		}

		case SkyEvent.TreeViewSetMessage: {
			try {
				TreeView.message = NormalizeTreeViewMessage(Payload?.message);

				return true;
			} catch {
				return false;
			}
		}

		case SkyEvent.TreeViewSetTitle: {
			try {
				if (
					Object.prototype.hasOwnProperty.call(Payload ?? {}, "title")
				) {
					TreeView.title =
						typeof Payload?.title === "string" ? Payload.title : "";
				}

				if (
					Object.prototype.hasOwnProperty.call(
						Payload ?? {},

						"description",
					)
				) {
					TreeView.description =
						typeof Payload?.description === "string"
							? Payload.description
							: undefined;
				}

				return true;
			} catch {
				return false;
			}
		}

		case SkyEvent.TreeViewRestoreState: {
			const State = (Payload?.state ?? Payload?.State ?? {}) as Record<
				string,
				unknown
			>;

			try {
				if (typeof State["Title"] === "string")
					TreeView.title = State["Title"];

				if (typeof State["Description"] === "string")
					TreeView.description = State["Description"];

				if (Object.prototype.hasOwnProperty.call(State, "Message")) {
					TreeView.message = NormalizeTreeViewMessage(
						State["Message"],
					);
				}

				if (Object.prototype.hasOwnProperty.call(State, "Badge")) {
					TreeView.badge = NormalizeTreeViewBadge(State["Badge"]);
				}

				return true;
			} catch {
				return false;
			}
		}

		case SkyEvent.TreeViewNodeExpanded: {
			return ApplyTreeViewExpanded(
				TreeView,

				String(Payload?.elementHandle ?? Payload?.handle ?? ""),

				Payload?.expanded === true,
			);
		}

		case SkyEvent.TreeViewSelectionChanged: {
			return SetTreeViewSelection(
				TreeView,

				TreeItemHandles(
					Payload?.selectedHandles ?? Payload?.selection ?? [],
				),
			);
		}

		default:
			return false;
	}
};
