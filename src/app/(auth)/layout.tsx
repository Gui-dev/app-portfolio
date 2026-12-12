import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

type AuthLayoutProps = {
	children: ReactNode;
};

export default function AuthLayout({ children }: AuthLayoutProps) {
	return (
		<div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 py-10">
			<div className="w-full max-w-[420px]">
				<Link
					className="mb-6 inline-flex items-center gap-2 rounded-md text-sm text-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
					href="/"
				>
					<ArrowLeft aria-hidden="true" className="size-4" />
					Voltar para o início
				</Link>
				<p className="mb-8 text-center font-display text-3xl font-bold text-fg">FolioCraft</p>
				<div className="rounded-2xl border border-border bg-surface-3 p-8">{children}</div>
			</div>
		</div>
	);
}
