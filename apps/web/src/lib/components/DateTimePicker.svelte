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

	function splitValue(input: string): { date: string; time: string } {
		const raw = input.replace('T', ' ').trim();
		const [datePart = '', timePart = ''] = raw.split(' ');
		return {
			date: /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : '',
			time: /^\d{2}:\d{2}$/.test(timePart) ? timePart : '00:00'
		};
	}

	function safeDate(input: string): DateValue | undefined {
		try {
			return input ? parseDate(input) : undefined;
		} catch {
			return undefined;
		}
	}

	const initial = untrack(() => splitValue(value));
	let selected = $state<DateValue | undefined>(safeDate(initial.date));
	let time = $state(initial.time);

	const hourOptions = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
	const minuteOptions = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

	function updateTime(hour: string, minute: string) {
		time = `${hour}:${minute}`;
		commit(selected, time);
	}

	// Re-sync only when the value changes externally (edit load, clear, reset).
	$effect(() => {
		const current = value;
		untrack(() => {
			const parsed = splitValue(current);
			const next = safeDate(parsed.date);
			if ((selected?.toString() ?? '') !== (next?.toString() ?? '') || time !== parsed.time) {
				selected = next;
				time = parsed.time;
			}
		});
	});

	function commit(next: DateValue | undefined, nextTime = time) {
		if (!next) {
			onChange('');
			return;
		}
		const hhmm = /^\d{2}:\d{2}$/.test(nextTime) ? nextTime : '00:00';
		onChange(`${next.toString()} ${hhmm}`);
	}

	function pickToday() {
		const now = new Date();
		const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
		time = hhmm;
		const date = today(getLocalTimeZone());
		selected = date;
		commit(date, hhmm);
		open = false;
	}

	function clear() {
		selected = undefined;
		time = '00:00';
		onChange('');
		open = false;
	}

	function fmt(date: DateValue | undefined): string {
		if (!date) return '';
		const month = String(date.month).padStart(2, '0');
		const day = String(date.day).padStart(2, '0');
		return `${date.year}-${month}-${day}`;
	}

	const display = $derived(
		selected ? `${fmt(selected)} ${time}` : (placeholder ?? t().admin.dateTimePick)
	);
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
			onValueChange={(next) => { selected = next; commit(next); }}
			locale={locale === 'id' ? 'id-ID' : 'en-US'}
			calendarLabel={t().admin.reviewedAtTime}
			captionLayout="dropdown"
			class="p-0"
		/>
		<div class="flex flex-wrap items-center justify-between gap-2 border-t border-line p-2">
			<div class="flex items-center gap-1.5 text-xs font-bold text-muted">
				<span>{t().admin.timeLabel}</span>
				<select value={time.slice(0, 2)} onchange={(e) => updateTime(e.currentTarget.value, time.slice(3, 5))} aria-label={t().admin.timeLabel} class="rounded-lg border border-line bg-surface px-1.5 py-1 text-sm font-normal text-ink">
					{#each hourOptions as hour (hour)}
						<option value={hour}>{hour}</option>
					{/each}
				</select>
				<span aria-hidden="true">:</span>
				<select value={time.slice(3, 5)} onchange={(e) => updateTime(time.slice(0, 2), e.currentTarget.value)} aria-label={t().admin.timeLabel} class="rounded-lg border border-line bg-surface px-1.5 py-1 text-sm font-normal text-ink">
					{#each minuteOptions as minute (minute)}
						<option value={minute}>{minute}</option>
					{/each}
				</select>
			</div>
			<div class="flex items-center gap-1">
				<button type="button" onclick={pickToday} class="rounded-full border border-line px-2.5 py-1 text-xs font-bold transition hover:border-brand">{t().admin.presetToday}</button>
				{#if selected}
					<button type="button" onclick={clear} class="rounded-full px-2.5 py-1 text-xs font-bold text-muted transition hover:text-ink">{t().admin.clear}</button>
				{/if}
			</div>
		</div>
	</Popover.Content>
</Popover.Root>
