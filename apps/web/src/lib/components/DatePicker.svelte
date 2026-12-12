<script lang="ts">
	import { today, getLocalTimeZone, parseDate, type DateValue } from '@internationalized/date';
	import { untrack } from 'svelte';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Calendar } from '$lib/components/ui/calendar/index.js';
	import { t, type Locale } from '$lib/locale.svelte';

	let {
		value,
		onChange,
		locale,
		placeholder,
		class: className = ''
	}: {
		value: string;
		onChange: (value: string) => void;
		locale: Locale;
		placeholder?: string;
		class?: string;
	} = $props();

	let open = $state(false);

	function safeDate(input: string): DateValue | undefined {
		try {
			return parseDate(input);
		} catch {
			return undefined;
		}
	}

	const initial = untrack(() => value);
	let selected = $state<DateValue | undefined>(safeDate(initial));

	// Re-sync only when the form value changes externally (edit load, clear).
	$effect(() => {
		const v = value;
		untrack(() => {
			const cur = selected?.toString() ?? '';
			if (cur !== v) selected = v ? safeDate(v) : undefined;
		});
	});

	function commit(next: DateValue | undefined) {
		selected = next;
		onChange(next?.toString() ?? '');
		open = false;
	}

	function fmt(date: DateValue | undefined): string {
		if (!date) return '';
		const d = new Date(date.year, date.month - 1, date.day);
		return d.toLocaleDateString(locale === 'id' ? 'id-ID' : 'en-US', {
			day: '2-digit',
			month: 'short',
			year: 'numeric'
		});
	}

	const display = $derived(selected ? fmt(selected) : (placeholder ?? t().admin.datePick));
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant="outline"
				class="h-9 w-full justify-start gap-2 px-2.5 text-left text-sm font-normal {className}"
			>
				<CalendarIcon class="size-4 shrink-0 text-muted" />
				<span class="truncate {selected ? 'text-ink' : 'text-muted'}">{display}</span>
			</Button>
		{/snippet}
	</Popover.Trigger>

	<Popover.Content class="w-auto p-0" align="start">
		<Calendar
			bind:value={selected}
			onValueChange={commit}
			locale={locale === 'id' ? 'id-ID' : 'en-US'}
			calendarLabel={t().admin.reviewedAt}
			class="p-0"
		/>
		<div class="flex items-center justify-between gap-2 border-t border-line p-2">
			<button type="button" onclick={() => commit(today(getLocalTimeZone()))} class="rounded-full border border-line px-2.5 py-1 text-xs font-bold transition hover:border-brand">{t().admin.presetToday}</button>
			{#if selected}
				<button type="button" onclick={() => commit(undefined)} class="rounded-full px-2.5 py-1 text-xs font-bold text-muted transition hover:text-ink">{t().admin.clear}</button>
			{/if}
		</div>
	</Popover.Content>
</Popover.Root>
