"use client";

import { useEffect, useState } from "react";

function stripProtocol(url: string): string {
	return url.replace(/^https?:\/\//, "").replace(/\/+$/, "");
}

/**
 * Host the public profile links point at. Uses the configured app URL for the
 * server render and the real browser host once mounted, so local and preview
 * environments never show the production domain.
 */
export function usePublicHost(): string {
	const [host, setHost] = useState(() => stripProtocol(process.env.NEXT_PUBLIC_APP_URL ?? ""));

	useEffect(() => {
		setHost(window.location.host);
	}, []);

	return host;
}
