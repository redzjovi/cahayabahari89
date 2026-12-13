<script lang="ts">
	import * as AlertDialog from '$lib/components/ui/alert-dialog/index.js';

	let {
		open,
		title,
		description = '',
		confirmLabel,
		cancelLabel,
		busy = false,
		onConfirm,
		onOpenChange
	}: {
		open: boolean;
		title: string;
		description?: string;
		confirmLabel: string;
		cancelLabel: string;
		busy?: boolean;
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
		<AlertDialog.Footer>
			<AlertDialog.Cancel disabled={busy}>{cancelLabel}</AlertDialog.Cancel>
			<AlertDialog.Action variant="destructive" disabled={busy} onclick={onConfirm}>
				{busy ? '…' : confirmLabel}
			</AlertDialog.Action>
		</AlertDialog.Footer>
	</AlertDialog.Content>
</AlertDialog.Root>
