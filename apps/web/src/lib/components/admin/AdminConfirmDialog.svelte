<script lang="ts">
	import * as AlertDialog from '$lib/components/ui/alert-dialog/index.js';

	let {
		open,
		title,
		description = '',
		confirmLabel,
		cancelLabel,
		busy = false,
		error = '',
		onConfirm,
		onOpenChange
	}: {
		open: boolean;
		title: string;
		description?: string;
		confirmLabel: string;
		cancelLabel: string;
		busy?: boolean;
		error?: string;
		onConfirm: () => void;
		onOpenChange: (open: boolean) => void;
	} = $props();
</script>

<AlertDialog.Root
	{open}
	onOpenChange={(next) => {
		if (busy && !next) return;
		onOpenChange(next);
	}}
>
	<AlertDialog.Content>
		<AlertDialog.Header>
			<AlertDialog.Title>{title}</AlertDialog.Title>
			{#if description}
				<AlertDialog.Description>{description}</AlertDialog.Description>
			{/if}
		</AlertDialog.Header>
		{#if error}
			<div class="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
				{error}
			</div>
		{/if}
		<AlertDialog.Footer>
			<AlertDialog.Cancel disabled={busy}>{cancelLabel}</AlertDialog.Cancel>
			<AlertDialog.Action variant="destructive" disabled={busy} onclick={onConfirm}>
				{busy ? '…' : confirmLabel}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
