"use client";

import * as Dialog from "@radix-ui/react-dialog";
import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";

export function EditorConflictDialog({
	open,
	onReload,
	onOverwrite,
}: {
	open: boolean;
	onReload: () => void;
	onOverwrite: () => void;
}): ReactElement {
	return (
		<Dialog.Root open={open}>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-50 bg-canvas/80 backdrop-blur-sm" />
				<Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-surface p-6 shadow-xl focus:outline-none">
					<Dialog.Title className="font-display text-lg font-bold text-fg">
						Perfil alterado em outra sessão
					</Dialog.Title>
					<Dialog.Description className="mt-2 text-sm text-muted">
						Este perfil foi atualizado em outra aba ou dispositivo. Recarregue a versão do servidor
						ou sobrescreva com suas alterações.
					</Dialog.Description>
					<div className="mt-6 flex justify-end gap-3">
						<Button onClick={onReload} type="button" variant="secondary">
							Recarregar versão do servidor
						</Button>
						<Button onClick={onOverwrite} type="button">
							Sobrescrever com minhas alterações
						</Button>
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
