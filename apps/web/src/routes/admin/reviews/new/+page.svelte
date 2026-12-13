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

<section class="w-full max-w-3xl px-4 py-6 lg:px-8">
	<h1 class="mt-3 text-2xl font-bold tracking-tight">{t().admin.newReview}</h1>
	<ReviewForm onSaved={backToList} onCancel={backToList} />
</section>
