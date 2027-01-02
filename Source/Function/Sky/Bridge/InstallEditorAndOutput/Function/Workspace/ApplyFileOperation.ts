/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorAndOutput/Function/Workspace/ApplyFileOperation.ts: applies one workbench file operation (copy, create, rename/move, delete); returns false on invoke failure.
 *
 * @module Bridge/InstallEditorAndOutput/Function/Workspace/ApplyFileOperation
 */

import Channel from "@codeeditorland/wind/Target/IPC/Channel.js";

import ApplyEntriesToModels from "../Edit/ApplyEntriesToModels.js";

import type Invoke from "../../Type/Invoke.js";

/** Applies one workbench file operation; returns false on invoke failure. */
export default async (Invoke: Invoke, FileOp: any): Promise<boolean> => {
	try {
		// extHostTypes FileEditType.File = 1 (`from`/`to`),
		// flat upstream `oldResource`/`newResource`, and legacy
		// `type = "create"|"rename"|"move"|"copy"|"delete"`
		// with `uri`/`oldUri`/`newUri` fields all normalize to
		// the same source/target/options view.
		const Options =
			FileOp.options && typeof FileOp.options === "object"
				? FileOp.options
				: {};

		const FromURI =
			FileOp.oldUri ?? FileOp.oldResource ?? FileOp.from;

		const ToURI =
			FileOp.newUri ?? FileOp.newResource ?? FileOp.to;

		const DeclaredType =
			typeof FileOp.type === "string" ? FileOp.type : "";

		const IsCopy =
			DeclaredType === "copy" ||
			Boolean(FromURI && ToURI && Options.copy === true);

		const IsCreate =
			DeclaredType === "create" ||
			(!FromURI && Boolean(ToURI || FileOp.uri));

		const IsDelete =
			DeclaredType === "delete" ||
			(Boolean(FromURI) &&
				!ToURI &&
				!IsCopy &&
				!IsCreate);

		const IsMove =
			DeclaredType === "rename" ||
			DeclaredType === "move" ||
			(Boolean(FromURI) && Boolean(ToURI) && !IsCopy);

		if (IsCopy) {
			if (!FromURI || !ToURI) return true;

			// No Mountain copy channel: route through the
			// workbench IBulkEditService as a ResourceFileEdit.
			const Result = await ApplyEntriesToModels([
				{
					metadata: FileOp.metadata,
					newResource: ToURI,
					oldResource: FromURI,
					options: { ...Options, copy: true },
				},
			]);

			return Result.Applied;
		}

		if (IsCreate) {
			const TargetURI = FileOp.uri ?? ToURI ?? undefined;

			if (TargetURI) {
				await Invoke("MountainIPCInvoke", {
					method: Channel.FileWriteFile,
					params: [TargetURI, ""],
				});
			}
		} else if (IsMove) {
			if (FromURI && ToURI) {
				await Invoke("MountainIPCInvoke", {
					method: Channel.FileRename,
					params: [
						FromURI,
						ToURI,
						{
							overwrite:
								Options.overwrite ?? false,
						},
					],
				});
			}
		} else if (IsDelete) {
			const TargetURI =
				FileOp.uri ??
				FileOp.oldUri ??
				FromURI ??
				undefined;

			if (TargetURI) {
				await Invoke("MountainIPCInvoke", {
					method: Channel.FileDelete,
					params: [
						TargetURI,
						{
							recursive:
								Options.recursive ?? false,
						},
					],
				});
			}
		}

		return true;
	} catch {
		return false;
	}
};
