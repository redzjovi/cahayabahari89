<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import ReviewForm from '$lib/components/ReviewForm.svelte';
	import { goto } from '$app/navigation';

	function backToList() {
		void goto(localize('/admin/reviews', locale.current));
	}
</script>

<svelte:head><title>{t().admin.newReview} — Admin</title></svelte:head>

<section class="content-wrap max-w-3xl py-10">
	<a href={localize('/admin/reviews', locale.current)} class="text-sm font-semibold text-muted underline hover:text-ink">&larr; {t().admin.reviewsTitle}</a>
	<h1 class="mt-3 font-display text-3xl font-bold">{t().admin.newReview}</h1>
	<ReviewForm onSaved={backToList} onCancel={backToList} />
</section>
