/**
 * # Sky/Source/Function/Sky/Bridge/InstallEditorOperations/Function/Inset/NormalizeInsetExtensionID.ts: normalizes an extension identifier into the workbench `ExtensionIdentifier` shape.
 *
 * @module Bridge/InstallEditorOperations/Function/Inset/NormalizeInsetExtensionID
 */

/** Normalizes an extension identifier into the workbench `ExtensionIdentifier` shape. */
export default (Value: any): any => {
	if (Value && typeof Value === "object") return Value;

	const Text = String(Value ?? "");

	return { _lower: Text.toLowerCase(), value: Text };
};
