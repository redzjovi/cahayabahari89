<script lang="ts">
	import { today, getLocalTimeZone, parseDate, type DateValue } from '@internationalized/date';
	import type { DateRange } from 'bits-ui';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { RangeCalendar } from '$lib/components/ui/range-calendar/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import { untrack } from 'svelte';
	import { t, type Locale } from '$lib/locale.svelte';

	let {
		from,
		to,
		locale,
		onChange,
		class: className = ''
	}: {
		from: string;
		to: string;
		locale: Locale;
		onChange: (from: string, to: string) => void;
		class?: string;
	} = $props();

	let open = $state(false);

	function safeDate(value: string): DateValue | undefined {
		try {
			return parseDate(value);
		} catch {
			return undefined;
		}
	}

	function makeRange(f: string, value: string): DateRange | undefined {
		if (!f) return undefined;
		const start = safeDate(f);
		if (!start) return undefined;
		return { start, end: value ? safeDate(value) : undefined };
	}

	const initial = untrack(() => ({ from, to }));
	let range = $state<DateRange | undefined>(makeRange(initial.from, initial.to));

	// Re-sync only when the URL (or a reset) changes from/to, not while the
	// user is mid-selection inside the calendar.
	$effect(() => {
		const f = from;
		const v = to;
		untrack(() => {
			const curFrom = range?.start?.toString() ?? '';
			const curTo = range?.end?.toString() ?? '';
			if (curFrom !== f || curTo !== v) range = makeRange(f, v);
		});
	});

	function commit(value: DateRange | undefined) {
		range = value;
		if (!value) {
			onChange('', '');
			return;
		}
		// Commit once, when both ends exist — not on the intermediate start click.
		if (!value.start || !value.end) return;
		onChange(value.start.toString(), value.end.toString());
	}

	type Preset = 'today' | 'last7' | 'last30' | 'month';
	function applyPreset(preset: Preset) {
		const end = today(getLocalTimeZone());
		const start =
			preset === 'last7'
				? end.subtract({ days: 6 })
				: preset === 'last30'
					? end.subtract({ days: 29 })
					: preset === 'month'
						? end.set({ day: 1 })
						: end;
		commit({ start, end });
		open = false;
	}

	function fmt(value: DateValue | undefined): string {
		if (!value) return '';
		const d = new Date(value.year, value.month - 1, value.day);
		return d.toLocaleDateString(locale === 'id' ? 'id-ID' : 'en-US', {
			day: '2-digit',
			month: 'short',
			year: 'numeric'
		});
	}

	const display = $derived.by(() => {
		const start = from ? safeDate(from) : undefined;
		if (!start) return t().admin.dateRangePick;
		const end = to ? safeDate(to) : undefined;
		return end ? `${fmt(start)} – ${fmt(end)}` : fmt(start);
	});
</script>

<Popover.Root bind:open>
	<Popover.Trigger>
		{#snippet child({ props })}
			<Button
				{...props}
				variant="outline"
				class="h-9 w-full justify-start gap-2 px-2.5 text-left text-sm font-normal {className}"
				aria-label={t().admin.reviewedAt}
			>
				<CalendarIcon class="size-4 shrink-0 text-muted" />
				<span class="truncate {from ? 'text-ink' : 'text-muted'}">{display}</span>
			</Button>
		{/snippet}
	</Popover.Trigger>

	<Popover.Content class="w-auto p-0" align="start">
		<div class="border-b border-line p-2">
			<RangeCalendar
				bind:value={range}
				onValueChange={commit}
				locale={locale === 'id' ? 'id-ID' : 'en-US'}
				calendarLabel={t().admin.reviewedAt}
				class="p-0"
			/>
		</div>
		<div class="flex flex-wrap items-center gap-1 p-2">
			<button type="button" onclick={() => applyPreset('today')} class="rounded-full border border-line px-2.5 py-1 text-xs font-bold transition hover:border-brand">{t().admin.presetToday}</button>
			<button type="button" onclick={() => applyPreset('last7')} class="rounded-full border border-line px-2.5 py-1 text-xs font-bold transition hover:border-brand">{t().admin.presetLast7}</button>
			<button type="button" onclick={() => applyPreset('last30')} class="rounded-full border border-line px-2.5 py-1 text-xs font-bold transition hover:border-brand">{t().admin.presetLast30}</button>
			<button type="button" onclick={() => applyPreset('month')} class="rounded-full border border-line px-2.5 py-1 text-xs font-bold transition hover:border-brand">{t().admin.presetThisMonth}</button>
			{#if from}
				<Separator class="mx-1 h-4" orientation="vertical" />
				<button type="button" onclick={() => { commit(undefined); open = false; }} class="rounded-full px-2.5 py-1 text-xs font-bold text-muted transition hover:text-ink">{t().admin.clear}</button>
			{/if}
		</div>
	</Popover.Content>
</Popover.Root>
