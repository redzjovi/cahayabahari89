<script lang="ts">
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import ReviewForm, { type ReviewInitial } from '$lib/components/ReviewForm.svelte';
	import { fetchJson } from '$lib/queries/fetcher';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { page } from '$app/state';

	let review = $state<ReviewInitial | null>(null);
	let loading = $state(true);
	let error = $state('');

	onMount(async () => {
		try {
			const data = await fetchJson<{ data: ReviewInitial }>(`/api/admin/reviews/${page.params.id}`);
			review = data.data;
		} catch {
			error = t().admin.loadFail;
		} finally {
			loading = false;
		}
	});

	function backToList() {
		void goto(localize('/admin/reviews', locale.current));
	}
</script>

<svelte:head><title>{t().admin.editReview} — Admin</title></svelte:head>

<section class="w-full max-w-3xl px-4 py-6 lg:px-8">
	<AdminPageHeader title={t().admin.reviewsTitle} description={t().admin.editReview} />
	{#if loading}
		<p class="mt-6 text-muted-foreground">…</p>
	{:else if error}
		<p class="mt-4 rounded-lg bg-red-500/10 p-3 text-sm font-medium text-red-500">{error}</p>
	{:else if review}
		<ReviewForm {review} onSaved={backToList} onCancel={backToList} />
	{/if}
</section>
