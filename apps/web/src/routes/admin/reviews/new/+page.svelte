<script lang="ts">
	import AdminPageHeader from '$lib/components/admin/AdminPageHeader.svelte';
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
	<AdminPageHeader title={t().admin.reviewsTitle} description={t().admin.newReview} />
	<ReviewForm onSaved={backToList} onCancel={backToList} />
</section>
