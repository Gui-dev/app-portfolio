"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactElement, useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";

export function LogoutButton({
	className,
	iconOnly = false,
}: {
	className?: string;
	iconOnly?: boolean;
}): ReactElement {
	const router = useRouter();
	const [isPending, setIsPending] = useState(false);
	const [error, setError] = useState<string | null>(null);

	async function handleLogout() {
		if (isPending) return;

		setIsPending(true);
		setError(null);

		try {
			const { error: signOutError } = await authClient.signOut();
			if (signOutError) throw new Error(signOutError.message);
			router.replace("/login");
			router.refresh();
		} catch {
			setError("Não foi possível sair. Tente novamente.");
			setIsPending(false);
		}
	}

	const label = isPending ? "Saindo…" : "Sair da conta";

	if (iconOnly) {
		return (
			<>
				<button
					aria-busy={isPending}
					aria-label={label}
					className={className}
					disabled={isPending}
					onClick={handleLogout}
					title="Sair da conta"
					type="button"
				>
					<LogOut aria-hidden="true" className="size-4" />
				</button>
				<span aria-live="polite" className="sr-only">
					{error ?? ""}
				</span>
			</>
		);
	}

	return (
		<div className="flex flex-col gap-2">
			<Button
				aria-busy={isPending}
				className={cn("w-fit", className)}
				disabled={isPending}
				onClick={handleLogout}
				type="button"
				variant="secondary"
			>
				<LogOut aria-hidden="true" className="size-4" />
				{label}
			</Button>
			{error ? (
				<p className="text-xs leading-4 text-danger" role="alert">
					{error}
				</p>
			) : null}
		</div>
	);
}
