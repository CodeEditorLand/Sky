/**
 * # Sky/Source/Function/Sky/Bridge/InstallWebView/Function/CustomEditor/CreateCustomEditorModel.ts: creates and registers one working-copy model for a resolved custom editor.
 *
 * @module Bridge/InstallWebView/Function/CustomEditor/CreateCustomEditorModel
 */

import EncodeBytesBase64 from "@codeeditorland/common/Target/Function/EncodeBytesBase64.js";

import { CelServiceKey, ReadCelService } from "../../../Services.Registry.js";
import type WebViewRuntime from "../../Type/WebViewRuntime.js";
import MountainEffect from "../Bridge/MountainEffect.js";
import ApplyCustomEditorSurfaceSnapshot from "./ApplyCustomEditorSurfaceSnapshot.js";
import CustomEditorModelKey from "./CustomEditorModelKey.js";

/** Creates and registers one working-copy model for a resolved custom editor. */
export default (
	Runtime: WebViewRuntime,
	Resource: any,
	ResourceURI: string,
	ViewType: string,
	Editable: boolean,
	BackupID: string | null,
	Input?: any,
): any => {
	const DirtyListeners = new Set<() => void>();

	const ReadonlyListeners = new Set<() => void>();

	const OrphanedListeners = new Set<() => void>();

	const ContentListeners = new Set<(Event?: any) => void>();

	const SaveListeners = new Set<(Event?: any) => void>();

	const Record: any = {
		BackupID,

		CurrentEditIndex: -1,

		Dirty: false,

		Disposed: false,

		Editable,

		Edits: [] as number[],

		FromBackup: Boolean(BackupID),

		HotExit: "Allowed",

		Resource,

		ResourceURI,

		SavePoint: -1,

		ViewType,
	};

	const Fire = (Listeners: Set<() => void>): void => {
		for (const Listener of [...Listeners]) {
			try {
				Listener();
			} catch {
				/* a listener failure must not break the model */
			}
		}
	};

	const FireEvent = (
		Listeners: Set<(Event?: any) => void>,

		Event?: any,
	): void => {
		for (const Listener of [...Listeners]) {
			try {
				Listener(Event);
			} catch {
				/* a listener failure must not break the model */
			}
		}
	};

	/** Whether a custom-document backup request is in flight for this model. */
	let BackupInFlight = false;

	/** Whether another backup was requested while one was in flight. */
	let BackupQueued = false;

	/** Whether the workbench `WorkingCopyBackupTracker` owns backup scheduling. */
	let TrackerOwnsBackups = false;

	/** Disposable returned by `IWorkingCopyService.registerWorkingCopy`. */
	let WorkingCopyRegistration: any;

	/**
	 * Takes one custom-document backup through Mountain's
	 * `webview.customEditor.backup` effect (which proxies the ext-host
	 * `$backup` and records the returned id in `CustomEditorProvider`) and
	 * records the returned id on this model.
	 */
	const RequestBackup = async (): Promise<string | undefined> => {
		if (!Record.Editable || Record.Disposed) return undefined;

		Record.HotExit = "Pending";

		const Reply = await MountainEffect(
			Runtime,
			"webview.customEditor.backup",
			{
				resource: Record.ResourceURI,

				viewType: Record.ViewType,
			},
		);

		if (Record.Disposed) return undefined;

		const BackupID =
			typeof Reply === "string"
				? Reply
				: typeof Reply?.backupId === "string"
					? Reply.backupId
					: undefined;

		if (BackupID) {
			Record.BackupID = BackupID;

			Record.HotExit = "Allowed";
		} else {
			Record.HotExit = "NotAllowed";
		}

		return BackupID;
	};

	/**
	 * Fallback backup scheduler used only when the workbench
	 * `IWorkingCopyService` is unavailable: the stock
	 * `WorkingCopyBackupTracker` owns scheduling whenever the model is
	 * registered as an `IWorkingCopy`. An edit arriving while a backup is in
	 * flight queues exactly one follow-up backup.
	 */
	const ScheduleBackup = (): void => {
		if (TrackerOwnsBackups) return;

		if (!Record.Editable || Record.Disposed) return;

		if (BackupInFlight) {
			BackupQueued = true;

			return;
		}

		BackupInFlight = true;

		void RequestBackup().finally(() => {
			BackupInFlight = false;

			if (BackupQueued && !Record.Disposed) {
				BackupQueued = false;

				ScheduleBackup();
			}
		});
	};

	const SetDirty = (Next: boolean, ClearFromBackup = false): void => {
		const Was = Record.Dirty || Record.FromBackup;

		if (ClearFromBackup) Record.FromBackup = false;

		Record.Dirty = Next;

		if (Next) {
			FireEvent(ContentListeners);

			ScheduleBackup();
		}

		if (Was !== (Record.Dirty || Record.FromBackup)) {
			Fire(DirtyListeners);
		}
	};

	const ResetEdits = (): void => {
		Record.Edits.length = 0;

		Record.CurrentEditIndex = -1;

		Record.SavePoint = -1;
	};

	/** Builds the `vscode-custom-editor:` working-copy resource the workbench backup handler expects. */
	const WorkingCopyResource = (() => {
		const Authority = ViewType.replace(/[^a-z0-9\-_]/gi, "-").toLowerCase();

		let Encoded = ResourceURI;

		try {
			const Bytes =
				typeof TextEncoder === "function"
					? new TextEncoder().encode(ResourceURI)
					: Uint8Array.from(ResourceURI, (Char) =>
							Char.charCodeAt(0),
						);

			Encoded = EncodeBytesBase64(Bytes);
		} catch {
			/* keep the raw URI when no byte encoder exists */
		}

		let Components: any = undefined;

		try {
			if (typeof Resource?.toJSON === "function") {
				Components = Resource.toJSON();
			} else {
				const URI = ReadCelService<any>(CelServiceKey.URI);

				const Parsed = URI?.parse?.(ResourceURI);

				if (typeof Parsed?.toJSON === "function") {
					Components = Parsed.toJSON();
				}
			}
		} catch {
			/* fall through to the minimal components */
		}

		if (!Components) {
			Components = {
				authority: "",
				fragment: "",
				path: ResourceURI,
				query: "",
				scheme: "file",
			};
		}

		const Descriptor = {
			authority: Authority,
			fragment: "",
			path: `/${Encoded}`,
			query: JSON.stringify(Components),
			scheme: "vscode-custom-editor",
		};

		try {
			const URI = ReadCelService<any>(CelServiceKey.URI);

			if (URI && typeof URI.from === "function") {
				return URI.from(Descriptor);
			}
		} catch {
			/* fall through to the plain components */
		}

		return Descriptor;
	})();

	/** Builds the `CustomDocumentBackupData` meta the workbench backup service persists. */
	const BuildBackupMeta = (BackupID: string | undefined): any => {
		let Components: any = undefined;

		try {
			Components =
				typeof WorkingCopyResource?.toJSON === "function"
					? WorkingCopyResource.toJSON()
					: undefined;

			if (Components && typeof Components.query === "string") {
				Components = JSON.parse(Components.query);
			}
		} catch {
			Components = undefined;
		}

		if (!Components) {
			Components = {
				authority: "",

				fragment: "",

				path: Record.ResourceURI,

				query: "",

				scheme: "file",
			};
		}

		const Webview = Input?.webview;

		return {
			backupId: BackupID ?? "",

			customTitle:
				typeof Input?.getTitle === "function"
					? Input.getTitle()
					: undefined,

			editorResource: Components,

			extension: undefined,

			iconPath: Input?.iconPath,

			viewType: Record.ViewType,

			webview: {
				options: Webview?.options ?? {},

				origin: Webview?.origin,

				state: Webview?.state,
			},
		};
	};

	const Model: any = {
		get backupId() {
			return Record.BackupID ?? undefined;
		},

		backup: async (_Token?: any) => {
			const BackupID = await RequestBackup();

			return { meta: BuildBackupMeta(BackupID) };
		},

		capabilities: 0,

		get name() {
			const Parts = Record.ResourceURI.split("/").filter(Boolean);

			return Parts[Parts.length - 1] ?? Record.ResourceURI;
		},

		onDidChangeContent: (Listener: (Event?: any) => void) => {
			ContentListeners.add(Listener);

			return {
				dispose: () => {
					ContentListeners.delete(Listener);
				},
			};
		},

		onDidSave: (Listener: (Event?: any) => void) => {
			SaveListeners.add(Listener);

			return {
				dispose: () => {
					SaveListeners.delete(Listener);
				},
			};
		},

		save: async (_Options?: any) => {
			const Target = await Model.saveCustomEditor();

			return !!Target;
		},

		typeId: "",

		get canHotExit() {
			return (
				typeof Record.BackupID === "string" &&
				Record.HotExit === "Allowed"
			);
		},

		dispose: () => {
			Record.Disposed = true;

			BackupQueued = false;

			try {
				WorkingCopyRegistration?.dispose?.();
			} catch {
				/* already unregistered */
			}

			DirtyListeners.clear();

			ContentListeners.clear();

			SaveListeners.clear();

			ReadonlyListeners.clear();

			OrphanedListeners.clear();

			Runtime.CustomEditorModels.delete(
				CustomEditorModelKey(
					Record.ResourceURI,

					Record.ViewType,
				),
			);
		},

		isDirty: () => Record.Dirty || Record.FromBackup,

		isOrphaned: () => false,

		isReadonly: () => !Record.Editable,

		onDidChangeDirty: (Listener: () => void) => {
			DirtyListeners.add(Listener);

			return {
				dispose: () => {
					DirtyListeners.delete(Listener);
				},
			};
		},

		onDidChangeOrphaned: (Listener: () => void) => {
			OrphanedListeners.add(Listener);

			return {
				dispose: () => {
					OrphanedListeners.delete(Listener);
				},
			};
		},

		onDidChangeReadonly: (Listener: () => void) => {
			ReadonlyListeners.add(Listener);

			return {
				dispose: () => {
					ReadonlyListeners.delete(Listener);
				},
			};
		},

		get resource() {
			return WorkingCopyResource;
		},

		revert: async (Options?: any) => {
			if (!Options?.soft) {
				if (
					(await MountainEffect(
						Runtime,

						"webview.customEditor.revert",

						{
							resource: Record.ResourceURI,

							viewType: Record.ViewType,
						},
					)) === undefined
				)
					return;
			}

			ResetEdits();

			FireEvent(ContentListeners);

			SetDirty(false, true);
		},

		saveCustomEditor: async () => {
			if (
				(await MountainEffect(
					Runtime,

					"webview.customEditor.save",

					{
						resource: Record.ResourceURI,

						viewType: Record.ViewType,
					},
				)) === undefined
			)
				return undefined;

			Record.SavePoint = Record.CurrentEditIndex;

			SetDirty(false, true);

			FireEvent(SaveListeners, {});

			return Record.Resource;
		},

		saveCustomEditorAs: async (_Source: any, Target: any) => {
			const TargetURI =
				typeof Target?.toString === "function"
					? Target.toString()
					: String(Target ?? "");

			if (!TargetURI) return false;

			if (
				(await MountainEffect(
					Runtime,

					"webview.customEditor.saveAs",

					{
						resource: Record.ResourceURI,

						target: TargetURI,

						viewType: Record.ViewType,
					},
				)) === undefined
			)
				return false;

			Record.SavePoint = Record.CurrentEditIndex;

			SetDirty(false, true);

			FireEvent(SaveListeners, {});

			return true;
		},

		get viewType() {
			return Record.ViewType;
		},
	};

	/** Pushes one edit id and publishes its undo/redo element. */
	const PushEdit = (EditID: number, Label: string): void => {
		const Removed = Record.Edits.splice(
			Record.CurrentEditIndex + 1,

			Record.Edits.length - Record.CurrentEditIndex,

			EditID,
		);

		if (Removed.length > 0) {
			void MountainEffect(Runtime, "webview.customEditor.disposeEdits", {
				editIDs: Removed,

				resource: Record.ResourceURI,

				viewType: Record.ViewType,
			});
		}

		Record.CurrentEditIndex = Record.Edits.length - 1;

		SetDirty(true);

		const UndoRedo = ReadCelService<any>(CelServiceKey.UndoRedo);

		if (typeof UndoRedo?.pushElement !== "function") return;

		try {
			UndoRedo.pushElement({
				code: "undoredo.customEditorEdit",

				label: Label || "Edit",

				redo: async () => {
					if (Record.CurrentEditIndex >= Record.Edits.length - 1)
						return;

					const Redone = Record.Edits[Record.CurrentEditIndex + 1];

					Record.CurrentEditIndex += 1;

					SetDirty(Record.CurrentEditIndex !== Record.SavePoint);

					await MountainEffect(Runtime, "webview.customEditor.redo", {
						editID: Redone,

						isDirty: Record.Dirty,

						resource: Record.ResourceURI,

						viewType: Record.ViewType,
					});
				},

				resource: Record.Resource,

				type: 0,

				undo: async () => {
					if (Record.CurrentEditIndex < 0) return;

					const Undone = Record.Edits[Record.CurrentEditIndex];

					Record.CurrentEditIndex -= 1;

					SetDirty(Record.CurrentEditIndex !== Record.SavePoint);

					await MountainEffect(Runtime, "webview.customEditor.undo", {
						editID: Undone,

						isDirty: Record.Dirty,

						resource: Record.ResourceURI,

						viewType: Record.ViewType,
					});
				},
			});
		} catch {
			/* undo service unavailable or rejected the element */
		}
	};

	/** Mirrors Mountain's custom-editor state into the local model. */
	const OnApplyEdits = (Event: Event): void => {
		const Detail: any = (Event as CustomEvent).detail;

		if (
			!Detail ||
			Detail.viewType !== Record.ViewType ||
			String(Detail.uri) !== Record.ResourceURI
		) {
			return;
		}

		// Outline and selection snapshots share the
		// `sky://editor/apply-text-edits` mirror with edit/save phases.
		// Fan them to the workbench outline/navigation surfaces before the
		// phase handling below (which returns early for edit phases).
		ApplyCustomEditorSurfaceSnapshot(
			Runtime,

			CustomEditorModelKey(Record.ResourceURI, Record.ViewType),

			Detail,
		);

		const Phase = String(Detail.phase ?? "");

		if (Phase === "Edited") {
			if (typeof Detail.editID === "number" && Detail.editID >= 0) {
				PushEdit(Detail.editID, String(Detail.label ?? ""));
			} else {
				SetDirty(true);
			}

			return;
		}

		if (Phase === "Saved") {
			Record.SavePoint = Record.CurrentEditIndex;

			SetDirty(false, true);

			FireEvent(SaveListeners, {});

			return;
		}

		if (Phase === "Reverted") {
			ResetEdits();

			SetDirty(false, true);

			return;
		}

		if (Phase === "Undone" || Phase === "Redone") {
			SetDirty(Boolean(Detail.dirty));

			return;
		}

		if (Phase === "Disposed") {
			Model.dispose();
		}
	};

	try {
		document.addEventListener("cel:editor:applyEdits", OnApplyEdits);

		const PreviousDispose = Model.dispose;

		Model.dispose = () => {
			try {
				document.removeEventListener(
					"cel:editor:applyEdits",

					OnApplyEdits,
				);
			} catch {
				/* non-DOM host */
			}

			PreviousDispose();
		};
	} catch {
		/* non-DOM host */
	}

	// Register the model as a workbench `IWorkingCopy` when the service is
	// exposed so the stock `WorkingCopyBackupTracker` owns backup
	// scheduling/shutdown flush and `IWorkingCopyBackupService` persists
	// the `CustomDocumentBackupData` meta; without the service the
	// model-side `ScheduleBackup` fallback stays the single scheduler.
	const WorkingCopyService = ReadCelService<any>(CelServiceKey.WorkingCopy);

	if (
		Record.Editable &&
		typeof WorkingCopyService?.registerWorkingCopy === "function"
	) {
		try {
			WorkingCopyRegistration =
				WorkingCopyService.registerWorkingCopy(Model);

			TrackerOwnsBackups = Boolean(WorkingCopyRegistration);
		} catch {
			/* already registered for this resource/typeId */
		}
	}

	Runtime.CustomEditorModels.set(
		CustomEditorModelKey(ResourceURI, ViewType),

		Model,
	);

	(globalThis as any).__CEL_CUSTOM_EDITOR_MODELS__ =
		Runtime.CustomEditorModels;

	// A document restored from a backup is dirty until saved or reverted;
	// take a fresh backup so the hot-exit id reflects the restored state
	// (a no-op when the workbench tracker already owns scheduling).
	if (Record.FromBackup) ScheduleBackup();

	return Model;
};
