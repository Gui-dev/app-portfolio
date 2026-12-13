"use client";

import { Copy, Layers, Moon, Settings, Sun } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { usePublicHost } from "./use-public-host";

const focusRing =
	"focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg";

export function EditorHeader({
	publicSlug,
	isPublished,
	isLight,
	onToggleTheme,
}: {
	publicSlug: string | null;
	isPublished: boolean;
	isLight: boolean;
	onToggleTheme: () => void;
}): ReactElement {
	const slug = publicSlug?.trim() || "seu-slug";
	const host = usePublicHost();

	async function copyPublicUrl() {
		try {
			await navigator.clipboard?.writeText?.(`${window.location.origin}/${slug}`);
		} catch {
			// Clipboard may be unavailable or denied; keep the editor stable.
		}
	}

	return (
		<header className="flex w-full min-w-0 items-center justify-between gap-4 border-b border-border/80 bg-bg/80 px-6 py-4 backdrop-blur-[8px]">
			<div className="flex shrink-0 items-center gap-3">
				<span
					aria-hidden="true"
					className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-violet text-fg"
				>
					<Layers aria-hidden="true" className="size-[18px]" />
				</span>
				<div className="flex flex-col">
					<span className="font-display text-[18px] font-bold leading-7 tracking-[-0.45px] text-fg">
						FolioCraft
					</span>
					<span className="text-xs leading-4 text-muted">Gerador de Portfólio & Currículo</span>
				</div>
			</div>

			<div className="flex min-w-0 items-center gap-3">
				<div className="inline-flex min-w-0 items-center gap-2 rounded-xl border border-border bg-bg px-3 py-1.5">
					{isPublished ? (
						<span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-success" />
					) : (
						<span className="shrink-0 rounded-full bg-warning/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-4 tracking-[0.5px] text-warning">
							Rascunho
						</span>
					)}
					<span className="min-w-0 truncate font-mono text-xs leading-4">
						<span className="text-fg/80">{host}/</span>
						<span className="font-bold text-accent-soft">{slug}</span>
					</span>
					<button
						aria-label="Copiar link do portfólio"
						className={`ml-1 shrink-0 rounded-md text-muted transition-colors hover:text-fg disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`}
						disabled={!isPublished}
						onClick={copyPublicUrl}
						title={
							isPublished ? "Copiar link do portfólio" : "Publique o portfólio para ativar o link"
						}
						type="button"
					>
						<Copy aria-hidden="true" className="size-3" />
					</button>
				</div>
				<Link
					className={`inline-flex shrink-0 items-center gap-2 rounded-xl border border-border px-3 py-1.5 text-sm text-fg/80 transition-colors hover:text-fg ${focusRing}`}
					href="/dashboard/settings"
				>
					<Settings aria-hidden="true" className="size-4" />
					Configurações
				</Link>
				<LogoutButton
					className={`grid size-9 shrink-0 place-items-center rounded-xl border border-border text-fg/80 transition-colors hover:text-fg ${focusRing}`}
					iconOnly
				/>
				<button
					aria-label="Alternar tema do editor"
					aria-pressed={isLight}
					className={`grid size-9 shrink-0 place-items-center rounded-xl border border-border text-fg/80 transition-colors hover:text-fg ${focusRing}`}
					onClick={onToggleTheme}
					type="button"
				>
					{isLight ? (
						<Moon aria-hidden="true" className="size-4" />
					) : (
						<Sun aria-hidden="true" className="size-4" />
					)}
				</button>
			</div>
		</header>
	);
}
