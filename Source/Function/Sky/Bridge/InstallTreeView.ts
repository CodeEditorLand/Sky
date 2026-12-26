/**
 * # Sky/Source/Function/Sky/Bridge/InstallTreeView.ts: thin router over the two-way tree-view bridge leaves.
 *
 * @module Bridge/InstallTreeView
 *
 * ## Contract
 *
 * - Default export `(Dependencies) -> Promise<void>` (from
 *   `InstallTreeView/Function/InstallTreeView.ts`) listens for
 *   `cel:tree-view:create`, `cel:tree-view:dispose` and `cel:tree-view:reveal`
 *   DOM events and attaches, clears or reveals on
 *   `__CEL_SERVICES__.TreeViewByViewId(viewId)`.
 * - `ProvideChildren(ViewID, Element?)` invokes `MountainIPCInvoke` with
 *   `Channel.TreeGetChildren` and `{ treeViewHandle, viewId }`, converts each
 *   raw item with `ToTreeItem`, skips malformed items individually, emits
 *   `cel:tree-view:items` through `Relay`, and returns the items; a failed
 *   request is logged and returns `undefined` (not an empty list) so the
 *   workbench does not cache a transient error as an empty tree.
 * - `AttachToDescriptor` keeps an existing `dataProvider`, otherwise assigns
 *   one whose `getChildren` calls `ProvideChildren`, and forwards the
 *   workbench's `onDidChangeSelectionAndFocus`, `onDidCollapseItem`,
 *   `onDidExpandItem` and `onDidChangeVisibility` events to Mountain via
 *   `ForwardTreeViewEvent`; legacy `onDidChangeSelection`,
 *   `onDidCollapseElement` and `onDidExpandElement` names are subscribed too
 *   when present.
 * - `AttachToDescriptor` also subscribes `onDidChangeCheckboxState` and
 *   forwards each toggle as `tree:checkboxChanged` (`{ viewId, updates: [{
 *   treeItemHandle, newState }] }`), and asks `tree:hasResolve` once per
 *   attach, storing the answer on the descriptor's `hasResolve` flag.
 *   `ToTreeItem` maps the ext-host `checkbox` (`{ isChecked, tooltip,
 *   accessibilityInformation }`) onto the workbench `ITreeItem.checkbox` field
 *   so tree items render checkboxes.
 * - `cel:tree-view:create` accepts either a single `{ viewId, extensionId }`
 *   or a batch `{ views: [...] }`; `cel:tree-view:dispose` clears
 *   `dataProvider`; `cel:tree-view:refresh` is owned by `Bridge.ts` (it calls
 *   `treeView.refresh()` directly) and is not re-handled here.
 * - `ApplyTreeViewUIState(GetServices, Channel, Payload)` (from
 *   `InstallTreeView/Function/ApplyTreeViewUIState.ts`) applies
 *   `sky://tree-view/set-badge`, `set-message`, `set-title`, `restore-state`,
 *   `node-expanded` and `selection-changed` to the live workbench tree view;
 *   `RevealTreeViewItem` (from `InstallTreeView/Function/RevealTreeViewItem.ts`)
 *   walks the loaded tree items and honours `select`, `focus` and `expand`
 *   options.
 *
 * ## Limits
 *
 * - A `cel:tree-view:create` for a view that is not resolvable yet is queued: `PendingAttach` retries when the workbench `IViewsService.onDidChangeViewVisibility` fires, on `cel:services-ready`, and on a bounded 250 ms timer (40 attempts); a later `cel:tree-view:create`/`dispose` for the same id also retries/clears it. `Bridge.ts`'s create-time options (`showCollapseAll`, `canSelectMany`, `manuallyManageCheckboxes`, drag/drop controller) are likewise retained for an unresolved view and re-applied on `cel:services-ready` and the same bounded 250 ms retry (40 attempts); a dispose clears the pending options and controller.
 * - `ToTreeItem` converts a string icon that looks like a URI or absolute path into URI components through `__CEL_SERVICES__.URI` (and keeps the raw value in `iconName`), and a bare icon id into `themeIcon: { id }` (keeping `themeIcon.color.id` when the wire item carries one so the workbench can tint the codicon); when `URI` is unavailable the path icon is left unset rather than passed as a raw string. Cocoon preserves a `{ light, dark }` icon pair as `icon` + `iconDark`; `ToTreeItem` emits `icon` as the light components and `iconDark` as the dark components (each falling back to the other half, matching upstream extHost's `iconDark: dark || light`), because the workbench tree renderer selects one half by theme and calls `URI.revive` on it rather than accepting a `{ light, dark }` pair. The raw values stay exposed as `iconName`/`iconDarkName`.
 * - Failures in `ProvideChildren` are logged via `RenderDevLog` and return `undefined`; event-forwarding errors are swallowed.
 * - Tree drag/drop reverse requests are sent by `Bridge.ts` (`tree.handleDrag`/`tree.handleDrop`/`tree.releaseDragOperation`), which Cocoon maps to `ExtHostTreeViews`; `Bridge.ts` also retains each drop `asFile()` entry per `requestId` and answers `sky://tree-view/resolveDropFileData` for the `$resolveDropFileData` file-byte path. This module only attaches the data provider and forwards selection/expand/collapse/visibility events.
 */

export type { default as CelTreeViewDescriptor } from "./InstallTreeView/Interface/CelTreeViewDescriptor.js";

export { default as NormalizeTreeViewBadge } from "./InstallTreeView/Function/NormalizeTreeViewBadge.js";

export { default as NormalizeTreeViewMessage } from "./InstallTreeView/Function/NormalizeTreeViewMessage.js";

export { default as TreeItemHandles } from "./InstallTreeView/Function/TreeItemHandles.js";

export { default as FindTreeItemByHandle } from "./InstallTreeView/Function/FindTreeItemByHandle.js";

export { default as ApplyTreeViewExpanded } from "./InstallTreeView/Function/ApplyTreeViewExpanded.js";

export { default as SetTreeViewSelection } from "./InstallTreeView/Function/SetTreeViewSelection.js";

export { default as RevealTreeViewItem } from "./InstallTreeView/Function/RevealTreeViewItem.js";

export { default as ApplyTreeViewUIState } from "./InstallTreeView/Function/ApplyTreeViewUIState.js";

export { default } from "./InstallTreeView/Function/InstallTreeView.js";
