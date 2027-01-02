/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Type/InstallEditorOperationsDependencies.ts: install-time dependencies supplied by the Sky bridge installer.
 *
 * @module Bridge/InstallEditorOperations/Type/InstallEditorOperationsDependencies
 */

/** Install-time dependencies supplied by the Sky bridge installer. */
export default interface InstallEditorOperationsDependencies {
	/** Register one `sky://` channel handler on the shared bridge. */
	Register: (
		Channel: string,

		Handler: (Payload: any) => void,
	) => Promise<void>;

	/** Read the exposed workbench service bag, or `null` before boot. */
	GetServices: () => {
		CodeEditorService?: {
			listCodeEditors?(): unknown[];

			onDidChangeActiveCodeEditor?(
				handler: (editor: unknown) => void,
			): void;
		};

		[key: string]: unknown;
	} | null;

	/** Invoke one Mountain IPC command. */
	Invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}
