/**
 * # Sky/Test/CommentsBridge.test.ts: behavior tests for the comments bridge installer.
 *
 * @module Test/CommentsBridge
 *
 * ## Contract
 *
 * - `InstallComments` registers `sky://comments/threads-changed` and fetches
 *   Mountain's `sky:comments:snapshot` on install and on
 *   `cel:comments:refresh`, applying `{ controllers, threads, activeThread }`
 *   to the workbench comment service (`registerCommentController`,
 *   `updateComments`, `setCurrentCommentThread`).
 * - `sky://comments/threads-changed` fans out `cel:comments:threads-changed`
 *   on `window` with the original payload and pushes thread changes into the
 *   mirror/service; `updateCommentingRanges` forwards resource hints through
 *   `updateCommentingRanges`.
 * - Mountain's `CommentsProvider` builds the snapshot with `controllers`,
 *   `threads` and `activeThread` and sends
 *   `ExtHostComments$provideCommentingRanges`; `DispatchMatch` answers
 *   `sky:comments:snapshot` (cross-package source contract checks; Mountain is
 *   not executed from Sky's test runner).
 * - `MUST` fail on any violation; no silent skip.
 *
 * ## Limits
 *
 * - The fake comment service captures the calls; the real Comments viewlet
 *   and thread model are not executed.
 */

import fs from "node:fs";

import path from "node:path";

import { fileURLToPath } from "node:url";

import { describe, expect, it, vi } from "vitest";

import InstallComments from "../Source/Function/Sky/Bridge/InstallComments.js";

import {
	CreateFakeBridge,
	CreateFakeURI,
	Flush,
	InstallFakeDOM,
	InstallFakeServices,
	InstallFakeTauri,
} from "./FakeBridge.js";

const Here = path.dirname(fileURLToPath(import.meta.url));

const LandRoot = path.resolve(Here, "../../..");

const Read = (Relative: string): string =>
	fs.readFileSync(path.join(LandRoot, Relative), "utf8");

const CommentsProvider = [
	Read(
		"Element/Mountain/Configuration/Source/Environment/Language/CommentsProvider/Emit/CommentsSnapshot.rs",
	),

	Read(
		"Element/Mountain/Configuration/Source/Environment/Language/CommentsProvider/Emit/SendProvideCommentingRanges.rs",
	),
].join("\n");

const DispatchMatch = Read(
	"Element/Mountain/Configuration/Source/IPC/WindServiceHandlers/DispatchMatch/Invoke/MountainIpcInvoke.rs",
);

const BuildInstall = async () => {
	const { Dispatched, Window } = InstallFakeDOM();

	const Snapshot = {
		activeThread: { controllerHandle: "c1", threadHandle: "t1" },

		controllers: [{ handle: "c1", label: "Comments" }],

		threads: [
			{
				controllerHandle: "c1",

				thread: { label: "Thread one" },

				threadHandle: "t1",
			},
		],
	};

	const { Calls } = InstallFakeTauri((Command, Args) => {
		if (
			Command === "MountainIPCInvoke" &&
			Args?.method === "sky:comments:snapshot"
		) {
			return Snapshot;
		}

		return undefined;
	});

	const CommentService = {
		registerCommentController: vi.fn(),

		setActiveCommentAndThread: vi.fn(),

		setCurrentCommentThread: vi.fn(),

		setWorkspaceComments: vi.fn(),

		unregisterCommentController: vi.fn(),

		updateCommentingRanges: vi.fn(),

		updateComments: vi.fn(),
	};

	InstallFakeServices({
		Comment: CommentService,

		URI: CreateFakeURI(),
	});

	const Bridge = CreateFakeBridge();

	await InstallComments({ Register: Bridge.Register });

	return {
		Bridge,

		Calls,

		CommentService,

		Dispatched,

		Snapshot,

		Window,
	};
};

describe("comments bridge behavior", () => {
	it("replays Mountain's snapshot on install and populates the comment service", async () => {
		const { Bridge, Calls, CommentService } = await BuildInstall();

		expect(Bridge.Channels.has("sky://comments/threads-changed")).toBe(
			true,
		);

		expect(
			Calls.some(
				(Call) =>
					Call.Command === "MountainIPCInvoke" &&
					Call.Args?.method === "sky:comments:snapshot",
			),
		).toBe(true);

		expect(CommentService.registerCommentController).toHaveBeenCalledWith(
			"c1",

			expect.any(Object),
		);

		expect(CommentService.updateComments).toHaveBeenCalledWith(
			"c1",

			expect.objectContaining({
				added: [expect.objectContaining({ label: "Thread one" })],
			}),
		);

		expect(CommentService.setCurrentCommentThread).toHaveBeenCalled();

		expect(CommentService.setActiveCommentAndThread).toHaveBeenCalledWith(
			"c1",

			expect.objectContaining({
				thread: expect.objectContaining({ label: "Thread one" }),
			}),
		);
	});

	it("refreshes the snapshot and pushes threads-changed updates into the service", async () => {
		const { Bridge, Calls, CommentService, Dispatched, Window } =
			await BuildInstall();

		Window.Dispatch("cel:comments:refresh", undefined);

		await Flush();

		expect(
			Calls.filter(
				(Call) =>
					Call.Command === "MountainIPCInvoke" &&
					Call.Args?.method === "sky:comments:snapshot",
			),
		).toHaveLength(2);

		const Update = {
			action: "createThread",

			controllerHandle: "c2",

			thread: { label: "New thread" },

			threadHandle: "t2",
		};

		await Bridge.Emit("sky://comments/threads-changed", Update);

		expect(CommentService.registerCommentController).toHaveBeenCalledWith(
			"c2",

			expect.any(Object),
		);

		expect(CommentService.updateComments).toHaveBeenCalledWith(
			"c2",

			expect.objectContaining({
				added: [expect.objectContaining({ label: "New thread" })],
			}),
		);

		expect(
			Dispatched.some(
				(Event) =>
					Event.Target === "window" &&
					Event.Type === "cel:comments:threads-changed" &&
					Event.Detail === Update,
			),
		).toBe(true);

		await Bridge.Emit("sky://comments/threads-changed", {
			action: "updateCommentingRanges",

			controllerHandle: "c2",

			thread: { resourceHints: ["file:///a.ts"] },
		});

		expect(CommentService.updateCommentingRanges).toHaveBeenCalledWith(
			"c2",

			["file:///a.ts"],
		);
	});

	it("Mountain builds the snapshot and sends commenting ranges through the ext host", () => {
		for (const Token of [
			"pub fn Fn(Environment:&MountainEnvironment) -> Value {",

			'"activeThread": ActiveThread',

			'"controllers": Controllers',

			'"threads": Threads',

			"CommentingRanges",
		]) {
			expect(CommentsProvider, Token).toContain(Token);
		}

		for (const Token of [
			'"sky:comments:snapshot"',

			"CommentsSnapshot::Fn(",
		]) {
			expect(DispatchMatch, Token).toContain(Token);
		}

		for (const Marker of [
			"pub async fn Fn(",

			'"ExtHostComments$provideCommentingRanges".to_string(),',
		]) {
			expect(CommentsProvider, Marker).toContain(Marker);
		}
	});

	it("reports structured provider errors and rejects workbench comment callbacks", async () => {
		const { Dispatched, Window } = InstallFakeDOM();

		const Structured = Object.assign(
			new Error("Renderer:Remote:-32000:provider gap"),

			{
				Code: -32000,

				DataJSON: {
					detail: "no provider is registered",

					method: "ExtHostComments$toggleReaction",
				},

				Detail: "no provider is registered",

				Message: "provider gap",

				Method: "ExtHostComments$toggleReaction",

				name: "RendererRpcError",
			},
		);

		InstallFakeTauri((Command, Args) => {
			if (
				Command === "MountainIPCInvoke" &&
				Args?.method === "sky:comments:snapshot"
			) {
				return {
					activeThread: {
						controllerHandle: "c-error",

						threadHandle: "t-error",
					},

					controllers: [{ handle: "c-error", label: "Comments" }],

					threads: [
						{
							controllerHandle: "c-error",

							thread: { label: "Thread one" },

							threadHandle: "t-error",
						},
					],
				};
			}

			if (
				Command === "MountainIPCInvoke" &&
				Args?.method === "cocoon:request"
			) {
				throw Structured;
			}

			return undefined;
		});

		const CommentService = {
			registerCommentController: vi.fn(),

			setActiveCommentAndThread: vi.fn(),

			setCurrentCommentThread: vi.fn(),

			setWorkspaceComments: vi.fn(),

			unregisterCommentController: vi.fn(),

			updateCommentingRanges: vi.fn(),

			updateComments: vi.fn(),
		};

		InstallFakeServices({ Comment: CommentService, URI: CreateFakeURI() });

		const Bridge = CreateFakeBridge();

		await InstallComments({ Register: Bridge.Register });

		const Controller = CommentService.registerCommentController.mock
			.calls[0]![1] as {
			toggleReaction: (
				Uri: unknown,

				Thread: unknown,

				Comment: unknown,

				Reaction: unknown,
			) => Promise<void>;
		};

		await expect(
			Controller.toggleReaction(
				{ path: "/a.ts", scheme: "file" },

				{ commentThreadHandle: 1 },

				{},

				"thumbsup",
			),
		).rejects.toBe(Structured);

		Window.Dispatch("cel:comments:provide-commenting-ranges", {
			controllerHandle: "c-error",
		});

		await Flush();

		const ErrorEvent = Dispatched.filter(
			(Event) =>
				Event.Target === "window" &&
				Event.Type === "cel:comments:error",
		).at(-1);

		expect(ErrorEvent?.Detail).toMatchObject({
			error: {
				code: -32000,

				data: {
					detail: "no provider is registered",

					method: "ExtHostComments$toggleReaction",
				},

				detail: "no provider is registered",

				message: "provider gap",

				method: "ExtHostComments$toggleReaction",

				name: "RendererRpcError",
			},

			method: "ExtHostComments$provideCommentingRanges",

			outcome: "Degraded",
		});
	});
});
