import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutosave } from "./use-autosave";

describe("useAutosave", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("should debounce save calls by 800ms", async () => {
		const save = vi.fn(async () => {});
		const { rerender } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		rerender({ values: { name: "B" } });
		expect(save).not.toHaveBeenCalled();
		await act(async () => {
			await vi.advanceTimersByTimeAsync(799);
		});
		expect(save).not.toHaveBeenCalled();
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1);
		});
		expect(save).toHaveBeenCalledTimes(1);
		expect(save).toHaveBeenCalledWith({ name: "B" });
	});

	it("should not save when values did not change", async () => {
		const save = vi.fn(async () => {});
		const values = { name: "A" };
		const { rerender } = renderHook(({ v }) => useAutosave({ values: v, save }), {
			initialProps: { v: values },
		});
		rerender({ v: values });
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1000);
		});
		expect(save).not.toHaveBeenCalled();
	});

	it("should expose saved status and timestamp after a successful save", async () => {
		const save = vi.fn(async () => {});
		const { result, rerender } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		rerender({ values: { name: "B" } });
		await act(async () => {
			await vi.advanceTimersByTimeAsync(800);
		});

		expect(result.current.status).toBe("saved");
		expect(result.current.savedAt).toBeInstanceOf(Date);
	});

	it("should expose error status when save rejects", async () => {
		const save = vi.fn(async () => {
			throw new Error("boom");
		});
		const { result, rerender } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		rerender({ values: { name: "B" } });
		await act(async () => {
			await vi.advanceTimersByTimeAsync(800);
		});

		expect(result.current.status).toBe("error");
	});

	it("should save the latest values immediately with saveNow", async () => {
		const save = vi.fn(async () => {});
		const { result, rerender } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		rerender({ values: { name: "B" } });
		expect(save).not.toHaveBeenCalled();

		await act(async () => {
			await result.current.saveNow();
		});

		expect(save).toHaveBeenCalledTimes(1);
		expect(save).toHaveBeenCalledWith({ name: "B" });
		expect(result.current.status).toBe("saved");
	});

	it("should not save the new baseline values after resetBaseline", async () => {
		const save = vi.fn(async () => {});
		const { result, rerender } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		rerender({ values: { name: "B" } });
		expect(result.current.isDirty).toBe(true);

		act(() => {
			result.current.resetBaseline({ name: "B" });
		});

		expect(result.current.isDirty).toBe(false);
		expect(result.current.status).toBe("idle");

		await act(async () => {
			await vi.advanceTimersByTimeAsync(1000);
		});

		expect(save).not.toHaveBeenCalled();
		expect(result.current.isDirty).toBe(false);
	});

	it("should save edits made during an in-flight save", async () => {
		let resolveFirst: (() => void) | undefined;
		const save = vi
			.fn()
			.mockImplementationOnce(
				() =>
					new Promise<void>((resolve) => {
						resolveFirst = resolve;
					}),
			)
			.mockResolvedValue(undefined);
		const { result, rerender } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		rerender({ values: { name: "B" } });
		await act(async () => {
			await vi.advanceTimersByTimeAsync(800);
		});
		expect(save).toHaveBeenCalledTimes(1);
		expect(result.current.status).toBe("saving");

		rerender({ values: { name: "C" } });
		await act(async () => {
			resolveFirst?.();
			await vi.advanceTimersByTimeAsync(0);
			await Promise.resolve();
			await Promise.resolve();
		});
		expect(save).toHaveBeenCalledTimes(2);
		expect(save).toHaveBeenLastCalledWith({ name: "C" });
		expect(result.current.status).toBe("saved");
		expect(result.current.isDirty).toBe(false);
	});

	it("should queue a saveNow issued while a save is in flight", async () => {
		let resolveFirst: (() => void) | undefined;
		const save = vi
			.fn()
			.mockImplementationOnce(
				() =>
					new Promise<void>((resolve) => {
						resolveFirst = resolve;
					}),
			)
			.mockResolvedValue(undefined);
		const { result, rerender } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		rerender({ values: { name: "B" } });
		await act(async () => {
			await vi.advanceTimersByTimeAsync(800);
		});
		expect(result.current.status).toBe("saving");

		rerender({ values: { name: "C" } });
		let pendingSave: Promise<boolean> | undefined;
		await act(async () => {
			pendingSave = result.current.saveNow();
		});
		expect(save).toHaveBeenCalledTimes(1);

		await act(async () => {
			resolveFirst?.();
			await pendingSave;
		});

		expect(save).toHaveBeenCalledTimes(2);
		expect(save).toHaveBeenLastCalledWith({ name: "C" });
		expect(result.current.status).toBe("saved");
	});

	it("should not call the save function again when nothing changed", async () => {
		const save = vi.fn(async () => {});
		const { result } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		await act(async () => {
			await result.current.saveNow();
		});

		expect(save).not.toHaveBeenCalled();
		expect(result.current.status).toBe("idle");
	});

	it("should recover from an error on the next save", async () => {
		const save = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue(undefined);
		const { result, rerender } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		rerender({ values: { name: "B" } });
		await act(async () => {
			await vi.advanceTimersByTimeAsync(800);
		});
		expect(result.current.status).toBe("error");
		expect(result.current.isDirty).toBe(true);

		await act(async () => {
			await result.current.saveNow();
		});

		expect(result.current.status).toBe("saved");
		expect(result.current.isDirty).toBe(false);
	});

	it("should not save when disabled", async () => {
		const save = vi.fn(async () => {});
		const { result, rerender } = renderHook(
			({ values }) => useAutosave({ values, save, enabled: false }),
			{ initialProps: { values: { name: "A" } } },
		);

		rerender({ values: { name: "B" } });
		await act(async () => {
			await vi.advanceTimersByTimeAsync(2000);
		});

		expect(save).not.toHaveBeenCalled();
		expect(result.current.isDirty).toBe(false);
	});

	it("should cancel the pending save on unmount", async () => {
		const save = vi.fn(async () => {});
		const { rerender, unmount } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		rerender({ values: { name: "B" } });
		unmount();
		await act(async () => {
			await vi.advanceTimersByTimeAsync(2000);
		});

		expect(save).not.toHaveBeenCalled();
	});

	it("should mark externally saved values as saved without another save", async () => {
		const save = vi.fn(async () => {});
		const { result, rerender } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		act(() => {
			result.current.markSaved({ name: "B" });
		});

		expect(result.current.isDirty).toBe(false);
		expect(result.current.status).toBe("saved");

		rerender({ values: { name: "B" } });
		await act(async () => {
			await vi.advanceTimersByTimeAsync(1000);
		});
		expect(save).not.toHaveBeenCalled();
	});

	it("should reset the baseline without a pending timer", () => {
		const save = vi.fn(async () => {});
		const { result } = renderHook(({ values }) => useAutosave({ values, save }), {
			initialProps: { values: { name: "A" } },
		});

		act(() => {
			result.current.resetBaseline({ name: "A" });
		});

		expect(result.current.isDirty).toBe(false);
		expect(result.current.status).toBe("idle");
	});
});
