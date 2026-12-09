"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AutosaveStatus = "idle" | "saving" | "saved" | "error";

export function useAutosave<T>({
	values,
	save,
	delay = 800,
	enabled = true,
}: {
	values: T;
	save: (values: T) => Promise<void> | void;
	delay?: number;
	enabled?: boolean;
}): {
	status: AutosaveStatus;
	savedAt: Date | null;
	isDirty: boolean;
	saveNow: () => Promise<boolean>;
	markSaved: (values: T) => void;
	resetBaseline: (values: T) => void;
} {
	const [status, setStatus] = useState<AutosaveStatus>("idle");
	const [savedAt, setSavedAt] = useState<Date | null>(null);
	const [isDirty, setIsDirty] = useState(false);
	const lastSavedSerializedRef = useRef<string | null>(null);
	const latestSerializedRef = useRef<string>("");
	const latestValuesRef = useRef(values);
	const saveRef = useRef(save);
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const inFlightRef = useRef<Promise<void> | null>(null);
	const queuedRef = useRef(false);
	const lastRunOkRef = useRef(true);

	saveRef.current = save;
	latestValuesRef.current = values;
	const serialized = JSON.stringify(values);
	latestSerializedRef.current = serialized;

	const flushSave = useCallback(async (): Promise<boolean> => {
		if (inFlightRef.current) {
			await inFlightRef.current;
			if (!lastRunOkRef.current) return false;
			if (latestSerializedRef.current !== lastSavedSerializedRef.current) {
				queuedRef.current = false;
				return flushSave();
			}
			return true;
		}
		if (!enabled) return false;
		if (timerRef.current) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}

		const snapshotSerialized = latestSerializedRef.current;
		if (lastSavedSerializedRef.current === snapshotSerialized) {
			setIsDirty(false);
			return true;
		}

		const snapshotValues = latestValuesRef.current;
		const run = (async () => {
			setStatus("saving");
			try {
				await saveRef.current(snapshotValues);
				lastSavedSerializedRef.current = snapshotSerialized;
				lastRunOkRef.current = true;
				setSavedAt(new Date());
				const currentSerialized = latestSerializedRef.current;
				if (currentSerialized === snapshotSerialized && !queuedRef.current) {
					setIsDirty(false);
					setStatus("saved");
				} else {
					setIsDirty(true);
				}
			} catch {
				lastRunOkRef.current = false;
				setStatus("error");
				setIsDirty(latestSerializedRef.current !== lastSavedSerializedRef.current);
			}
		})();

		inFlightRef.current = run;
		try {
			await run;
		} finally {
			if (inFlightRef.current === run) inFlightRef.current = null;
		}

		// Flush changes that arrived while the save was in flight, but never retry after an error.
		if (lastRunOkRef.current && latestSerializedRef.current !== lastSavedSerializedRef.current) {
			queuedRef.current = false;
			return flushSave();
		}
		queuedRef.current = false;

		return lastRunOkRef.current && latestSerializedRef.current === lastSavedSerializedRef.current;
	}, [enabled]);

	useEffect(() => {
		if (!enabled) return;
		const currentSerialized = serialized;
		if (lastSavedSerializedRef.current === null) {
			lastSavedSerializedRef.current = currentSerialized;
			setIsDirty(false);
			return;
		}

		const dirty = currentSerialized !== lastSavedSerializedRef.current;
		setIsDirty(dirty);
		if (!dirty) return;

		if (timerRef.current) clearTimeout(timerRef.current);
		timerRef.current = setTimeout(() => {
			void flushSave();
		}, delay);

		return () => {
			if (timerRef.current) clearTimeout(timerRef.current);
		};
	}, [delay, enabled, flushSave, serialized]);

	const markSaved = useCallback((values: T) => {
		if (timerRef.current) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		queuedRef.current = false;
		const baseline = JSON.stringify(values);
		lastSavedSerializedRef.current = baseline;
		latestSerializedRef.current = baseline;
		latestValuesRef.current = values;
		setIsDirty(false);
		setStatus("saved");
		setSavedAt(new Date());
	}, []);

	const resetBaseline = useCallback((values: T) => {
		if (timerRef.current) {
			clearTimeout(timerRef.current);
			timerRef.current = null;
		}
		queuedRef.current = false;
		const baseline = JSON.stringify(values);
		lastSavedSerializedRef.current = baseline;
		latestSerializedRef.current = baseline;
		latestValuesRef.current = values;
		setIsDirty(false);
		setStatus("idle");
	}, []);

	return { status, savedAt, isDirty, saveNow: flushSave, markSaved, resetBaseline };
}
