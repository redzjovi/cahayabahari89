<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import Field from '$lib/components/Field.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount } from 'svelte';

	const slug = $derived(page.params.slug as string);

	let error = $state('');
	let loading = $state(true);
	let notFound = $state(false);
	let pName = $state('');

	const canView = $derived(adminSession.can('roles.manage'));

	onMount(async () => {
		adminSession.init();
		if (adminSession.user) { /* layout already cached */ } else if (!(await adminSession.refresh())) return;
		if (!canView) {
			loading = false;
			return;
		}
		try {
			const res = await adminSession.api('/api/admin/permissions');
			if (!res.ok) throw new Error('load');
			const rows = ((await res.json()) as { data: { slug: string; name: string }[] }).data;
			const found = rows.find((r) => r.slug === slug);
			if (!found) {
				notFound = true;
				return;
			}
			pName = found.name;
		} catch {
			error = t().admin.loadFail;
		} finally {
			loading = false;
		}
	});

	async function save(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		try {
			const res = await adminSession.api(`/api/admin/permissions/${slug}`, {
				method: 'PATCH',
				body: JSON.stringify({ name: pName })
			});
			if (!res.ok) {
				const ej = (await res.json()) as { message?: string; errors?: Record<string, string | string[]> };
				const err = ej.message ?? Object.values(ej.errors ?? {}).flat().join(' ') ?? '';
				error = err || t().admin.loadFail;
				return;
			}
			await goto(localize('/admin/permissions', locale.current));
		} catch {
			error = t().admin.loadFail;
		}
	}
</script>

<svelte:head><title>{t().admin.editItem}: {slug} — Admin</title></svelte:head>

<section class="mx-auto w-full max-w-3xl px-4 py-6 lg:px-8">
	<a href={localize('/admin/permissions', locale.current)} class="text-sm font-semibold text-muted-foreground underline hover:text-foreground">&larr; {t().admin.permissionsTitle}</a>
	<h1 class="mt-3 text-2xl font-bold tracking-tight">{t().admin.editItem}: <span class="font-mono text-2xl">{slug}</span></h1>

	{#if !canView}
		<p class="mt-6 rounded-xl border p-6 text-muted-foreground">{t().admin.noAccess}</p>
	{:else if loading}
		<p class="mt-6 text-muted-foreground">…</p>
	{:else if notFound}
		<p class="mt-6 rounded-xl border p-6 text-muted-foreground">404</p>
	{:else}
		{#if error}<p class="mt-4 rounded-lg bg-red-500/10 p-3 text-sm font-medium text-red-500">{error}</p>{/if}
		<form onsubmit={save} class="mt-6 grid gap-4 rounded-xl border bg-card p-6">
			<Field label={t().admin.permissionSlug}><span class="block w-full rounded-lg border border-line bg-band px-4 py-2.5 font-mono text-sm font-normal text-muted-foreground">{slug}</span></Field>
			<Field label={t().admin.permissionName} required><input bind:value={pName} required minlength="2" class="w-full rounded-lg border px-4 py-2.5 font-normal" /></Field>
			<p class="text-xs text-muted-foreground sm:pl-[196px]">{t().admin.permissionsNote}</p>
			<div class="flex gap-2 sm:pl-[196px]">
				<button type="submit" class="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">{t().admin.save}</button>
				<a href={localize('/admin/permissions', locale.current)} class="rounded-lg border px-4 py-2 text-sm font-medium">{t().admin.cancel}</a>
			</div>
		</form>
	{/if}
</section>
