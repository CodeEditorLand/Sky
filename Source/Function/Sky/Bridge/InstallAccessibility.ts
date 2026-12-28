/**
 * # Element/Sky/Source/Function/Sky/Bridge/InstallAccessibility.ts: runtime accessibility shim for pinned upstream VS Code 1.152 defaults.
 *
 * @module Bridge/InstallAccessibility
 *
 * ## Contract
 *
 * - `InstallAccessibility({ RegisterCleanup? })`: runs in the workbench renderer
 *   and patches the stock DOM after mount and on subsequent mutations. It does
 *   not import or edit upstream VS Code sources.
 * - Getting-started progressbar: moves `role="progressbar"` from the outer
 *   track to `.progress-bar-inner` (the element that already owns
 *   `aria-valuemin/now/max`), adds an accessible name and mirrors the tooltip
 *   into `aria-valuetext`.
 * - Getting-started index lists: wraps non-`li` direct children of the
 *   getting-started `ul` lists in `li` so `ul` owns only list items.
 * - Editor tabs: strips `tabindex` from descendants of `.tab[role="tab"]` at
 *   rest (upstream makes the active tab's close/unpin action focusable inside
 *   the tab widget). A capture-phase Tab handler moves keyboard focus from the
 *   focused tab into its visible action bar on demand; `focusout`/window blur
 *   removes the temporary `tabindex` again. Tablist/tab roles, aria state and
 *   the outer tab's roving tabindex stay owned by upstream.
 *
 * ## Limits
 *
 * - The shim only runs in a browser-like DOM with `document`, `window` and
 *   `MutationObserver`; under SSR/Node it returns without touching anything.
 * - The progressbar accessible name is the English label
 *   `Walkthrough progress` (the workbench is English in this profile).
 * - The keyboard bridge only redirects plain Tab from the focused tab when its
 *   action bar is visible (`!close-action-off && !sticky-compact`); Shift+Tab,
 *   Ctrl+W and Shift+F10 context menu keep upstream behaviour.
 */

type AccessibilityDependencies = {

	RegisterCleanup?: (Cleanup: () => void) => void;
};

const ProgressAccessibleName = "Walkthrough progress";

const AllowedListChildTags = new Set(["LI", "SCRIPT", "TEMPLATE"]);

/** Move progressbar semantics onto the element that carries the ARIA values. */
export const PatchProgressBar = (Element: HTMLElement): void => {

	const Outer = Element.closest<HTMLElement>(".progress-bar-outer");

	const Inner = Outer
		? Outer.querySelector<HTMLElement>(".progress-bar-inner")

		: Element.classList.contains("progress-bar-inner")

			? Element
			: null;

	if (!Inner) return;

	if (Outer?.getAttribute("role") === "progressbar") {
		Outer.removeAttribute("role");
	}

	if (Inner.getAttribute("role") !== "progressbar") {
		Inner.setAttribute("role", "progressbar");
	}

	if (!Inner.getAttribute("aria-label")) {
		Inner.setAttribute("aria-label", ProgressAccessibleName);
	}

	if (!Inner.hasAttribute("aria-valuemin")) {
		Inner.setAttribute("aria-valuemin", "0");
	}

	if (!Inner.hasAttribute("aria-valuenow")) {
		Inner.setAttribute("aria-valuenow", "0");
	}

	if (!Inner.hasAttribute("aria-valuemax")) {
		Inner.setAttribute("aria-valuemax", "0");
	}

	const Title = Inner.getAttribute("title");

	if (Title && Inner.getAttribute("aria-valuetext") !== Title) {
		Inner.setAttribute("aria-valuetext", Title);
	}
};

/** Patch every getting-started progressbar under `Root`. */
export const ApplyProgressBarSemantics = (Root: ParentNode): void => {

	for (const Element of Array.from(
		Root.querySelectorAll<HTMLElement>(
			".progress-bar-outer, .progress-bar-inner",
		),
	)) {
		PatchProgressBar(Element);
	}
};

/** Wrap non-list-item children of one getting-started list in `li`. */
export const WrapListItems = (List: HTMLElement, Doc: Document): void => {

	for (const Child of Array.from(List.children)) {
		const Tag = Child.tagName.toUpperCase();

		if (AllowedListChildTags.has(Tag)) continue;

		const Item = Doc.createElement("li");

		List.insertBefore(Item, Child);

		Item.appendChild(Child);
	}
};

/** Patch every getting-started index list under `Root`. */
export const ApplyGettingStartedListMarkup = (
	Root: ParentNode,

	Doc: Document,
): void => {

	for (const List of Array.from(
		Root.querySelectorAll<HTMLElement>(
			".gettingStartedContainer .index-list ul, .gettingStartedContainer .gettingStartedSlideCategories ul",
		),
	)) {
		WrapListItems(List, Doc);
	}
};

/** Remove `tabindex` from descendants of editor tabs, keeping a focused action. */
export const StripTabActionTabIndex = (
	Root: ParentNode,

	Doc: Document,
): void => {

	const Active = Doc.activeElement;

	for (const Element of Array.from(
		Root.querySelectorAll<HTMLElement>('.tab[role="tab"] [tabindex]'),
	)) {
		if (Element === Active) continue;

		Element.removeAttribute("tabindex");
	}
};

/** Remove every tab-action `tabindex`, including the focused action. */
export const ClearTabActionTabIndex = (Root: ParentNode): void => {

	for (const Element of Array.from(
		Root.querySelectorAll<HTMLElement>('.tab[role="tab"] [tabindex]'),
	)) {
		Element.removeAttribute("tabindex");
	}
};

/** Move focus from one focused tab into its visible action bar. */
export const FocusTabAction = (Tab: HTMLElement): boolean => {

	if (!Tab.matches('.tab[role="tab"]')) return false;

	if (
		Tab.classList.contains("close-action-off") ||
		Tab.classList.contains("sticky-compact")
	) {
		return false;
	}

	const Actions = Tab.querySelector<HTMLElement>(".tab-actions");

	if (!Actions) return false;

	const Action = Array.from(
		Actions.querySelectorAll<HTMLElement>(".action-label"),
	).find(
		(Candidate) =>
			!Candidate.classList.contains("disabled") &&
			Candidate.getAttribute("aria-disabled") !== "true",
	);

	if (!Action) return false;

	Action.setAttribute("tabindex", "0");

	Action.focus();

	return true;
};

/** Handle the capture-phase Tab bridge for a focused editor tab. */
export const HandleAccessibilityKeyDown = (
	Event: KeyboardEvent,

	Doc: Document,
): boolean => {

	if (
		Event.key !== "Tab" ||
		Event.shiftKey ||
		Event.altKey ||
		Event.ctrlKey ||
		Event.metaKey
	) {
		return false;
	}

	const Active = Doc.activeElement as HTMLElement | null;

	if (!Active || typeof Active.matches !== "function") return false;

	if (!FocusTabAction(Active)) return false;

	Event.preventDefault();

	return true;
};

/** Clear tab-action tab stops when focus leaves the action bar. */
const ClearFocusedTabActions = (
	Target: EventTarget | null,

	Doc: Document,
): void => {

	const Element = Target as HTMLElement | null;

	const Actions = Element?.closest?.<HTMLElement>(".tab-actions");

	if (!Actions) return;

	for (const Item of Array.from(
		Actions.querySelectorAll<HTMLElement>("[tabindex]"),
	)) {
		if (Item !== Doc.activeElement) Item.removeAttribute("tabindex");
	}
};

/** Install the runtime accessibility shim in the current workbench document. */
const InstallAccessibility = async ({
	RegisterCleanup,
}: AccessibilityDependencies = {}): Promise<void> => {

	if (typeof document === "undefined" || typeof window === "undefined") {
		return;
	}

	const Doc = document;

	const ResolveRoot = (): HTMLElement =>
		Doc.querySelector<HTMLElement>(".monaco-workbench") ??
		Doc.documentElement;

	const ApplyAll = (): void => {
		const Root = ResolveRoot();

		ApplyProgressBarSemantics(Root);

		ApplyGettingStartedListMarkup(Root, Doc);

		StripTabActionTabIndex(Root, Doc);
	};

	ApplyAll();

	const Observer =
		typeof MutationObserver === "undefined"
			? null
			: new MutationObserver((Records) => {
					let Progress = false;

					let Lists = false;

					let Tabs = false;

					for (const Record of Records) {
						const Target = Record.target as Element;

						if (Record.type === "attributes") {
							if (
								Target.closest?.(".category-progress") ||
								Target.matches?.(
									".progress-bar-outer, .progress-bar-inner",
								)
							) {
								Progress = true;
							}

							if (
								Target.closest?.('.tab[role="tab"]') ||
								Target.matches?.(".tab")
							) {
								Tabs = true;
							}

							if (
								Target.matches?.("ul") ||
								Target.closest?.(".index-list")
							) {
								Lists = true;
							}

							continue;
						}

						for (const Node of Array.from(Record.addedNodes)) {
							if (Node.nodeType !== 1) continue;

							const Added = Node as Element;

							if (
								Added.closest?.(".category-progress") ||
								Added.matches?.(
									".progress-bar-outer, .progress-bar-inner",
								) ||
								Added.querySelector?.(
									".progress-bar-outer, .progress-bar-inner",
								)
							) {
								Progress = true;
							}

							if (
								Added.closest?.(
									".index-list ul, .gettingStartedSlideCategories ul",
								) ||
								Added.matches?.("ul") ||
								Added.querySelector?.(
									".index-list ul, .gettingStartedSlideCategories ul",
								)
							) {
								Lists = true;
							}

							if (
								Added.closest?.('.tab[role="tab"]') ||
								Added.matches?.(
									".tab, .tab-actions, [tabindex]",
								) ||
								Added.querySelector?.(
									".tab, .tab-actions, [tabindex]",
								)
							) {
								Tabs = true;
							}
						}
					}

					const CurrentRoot = ResolveRoot();

					if (Progress) ApplyProgressBarSemantics(CurrentRoot);

					if (Lists) ApplyGettingStartedListMarkup(CurrentRoot, Doc);

					if (Tabs) StripTabActionTabIndex(CurrentRoot, Doc);
				});

	Observer?.observe(Doc.documentElement, {
		attributeFilter: [
			"aria-valuemin",
			"aria-valuenow",
			"aria-valuemax",
			"role",
			"tabindex",
			"title",
		],

		attributes: true,

		childList: true,

		subtree: true,
	});

	const OnKeyDown = (Event: KeyboardEvent): void => {
		HandleAccessibilityKeyDown(Event, Doc);
	};

	const OnFocusOut = (Event: FocusEvent): void => {
		ClearFocusedTabActions(Event.target, Doc);
	};

	const OnWindowBlur = (): void => {
		ClearTabActionTabIndex(ResolveRoot());
	};

	Doc.addEventListener("keydown", OnKeyDown, true);

	Doc.addEventListener("focusout", OnFocusOut, true);

	window.addEventListener("blur", OnWindowBlur);

	RegisterCleanup?.(() => {
		Observer?.disconnect();

		Doc.removeEventListener("keydown", OnKeyDown, true);

		Doc.removeEventListener("focusout", OnFocusOut, true);

		window.removeEventListener("blur", OnWindowBlur);
	});
};

export default InstallAccessibility;
