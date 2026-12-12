<script lang="ts">
	import { t, locale } from '$lib/locale.svelte';
	import { localize, parseLocalized } from '$lib/routes';
	import { page } from '$app/state';
	import { reveal } from '$lib/reveal';
	import { cart, buildSingleWhatsAppLink } from '$lib/cart.svelte';
	import ProductCard from '$lib/components/ProductCard.svelte';
	import PhotoPlaceholder from '$lib/components/PhotoPlaceholder.svelte';
	import { preview } from '$lib/preview.svelte';

	let { data } = $props();
	const p = $derived(data.product as any);
	const gallery = $derived((p.images ?? []) as { url?: string; alt?: string | null }[]);
	let selected = $state(0);
	let justAdded = $state(false);
	let qty = $state(1);

	function openGallery() {
		const items = gallery
			.filter((g) => g.url)
			.map((g) => ({ src: g.url as string, alt: g.alt ?? p.name }));
		if (!items.length) return;
		const urls = items.map((i) => i.src);
		const currentUrl = gallery[Math.min(selected, gallery.length - 1)]?.url;
		preview.openList(items, Math.max(urls.indexOf(currentUrl ?? ''), 0));
	}

	function thumbKeys(e: KeyboardEvent, i: number) {
		if (preview.current) return; // lightbox owns arrow keys while open
		if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
		e.preventDefault();
		const n = (i + (e.key === 'ArrowRight' ? 1 : -1) + gallery.length) % gallery.length;
		selected = n;
		document.getElementById(`thumb-${n}`)?.focus();
	}

	// CMS-managed number (contact.whatsapp) via layout data, const fallback in lib.
	// svelte-ignore state_referenced_locally
	const waNumber = (data as { waNumber?: string }).waNumber || '6287877118199';
	const waLink = $derived(buildSingleWhatsAppLink(p.name, p.sku ?? p.slug, waNumber));

	function idr(n: number) {
		return n.toLocaleString(locale.current === 'id' ? 'id-ID' : 'en-US');
	}

	type ReviewItem = {
		id: number;
		authorName: string;
		rating: number;
		body: string;
		source: 'manual' | 'shopee' | 'tokopedia';
		sourceUrl: string | null;
		reviewedAt: string | null;
		createdAt: string | null;
	};
	type ReviewData = {
		data: ReviewItem[];
		meta: {
			total: number;
			average: number;
			reviewCount: number;
			distribution: Record<string, number>;
		};
	};
	const reviewData = $derived((data.reviews as ReviewData) ?? {
		data: [],
		meta: { total: 0, average: 0, reviewCount: 0, distribution: {} }
	});
	const reviewCount = $derived(reviewData.meta.reviewCount ?? reviewData.meta.total);
	const reviewAvg = $derived(reviewData.meta.average || 0);
	const reviewRating = $derived(Number(data.reviewRating) || 0);
	const reviewPage = $derived(Number(data.reviewPage) || 1);
	const reviewPageCount = $derived(Number(data.reviewPageCount) || 1);
	const distribution = $derived(reviewData.meta.distribution ?? {});

	function ratingCount(n: number): number {
		return Number(distribution[String(n)] ?? distribution[n] ?? 0);
	}

	/** Link to a review page/filter, preserving every other query param. */
	function reviewHref(rating: number | null, pageNo = 1): string {
		const u = new URL(page.url);
		if (rating) u.searchParams.set('reviews_rating', String(rating));
		else u.searchParams.delete('reviews_rating');
		if (pageNo > 1) u.searchParams.set('reviews_page', String(pageNo));
		else u.searchParams.delete('reviews_page');
		u.hash = 'reviews';
		return u.pathname + u.search + u.hash;
	}

	function fmtReviewDate(value: string | null) {
		if (!value) return '';
		const raw = value.replace('T', ' ').trim();
		const [datePart, timePart] = raw.split(' ');
		const [y, m, d] = datePart.split('-').map(Number);
		if (!y || !m || !d) return value;
		const date = new Date(Date.UTC(y, m - 1, d));
		const base = date.toLocaleDateString(locale.current === 'id' ? 'id-ID' : 'en-US', {
			year: 'numeric',
			month: 'short',
			day: '2-digit',
			timeZone: 'UTC'
		});
		return timePart && timePart !== '00:00' ? `${base}, ${timePart}` : base;
	}

	function sourceLabel(src: ReviewItem['source']) {
		return src === 'shopee' ? t().detail.reviewSourceShopee : t().detail.reviewSourceTokopedia;
	}

	/** Only http(s) links are ever rendered; validation already enforces it. */
	function safeUrl(value: string | null) {
		return value && /^https?:\/\//i.test(value) ? value : null;
	}

	function addToCart() {
		const firstImage = gallery[0]?.url ?? '';
		cart.add({
			slug: p.slug,
			name: p.name,
			price: p.price,
			imageUrl: firstImage
		}, qty);
		justAdded = true;
		setTimeout(() => { justAdded = false; qty = 1; }, 300);
	}

	/**
	 * Smart back: if the visitor arrived from the filtered products list,
	 * go back() to preserve filters, page, and scroll. Otherwise fall through
	 * to the plain list href (direct visits, new tabs, shared links).
	 * Runs only on click, so document/history access is client-safe.
	 */
	function goBack(e: MouseEvent) {
		if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		try {
			const ref = new URL(document.referrer);
			if (ref.origin !== location.origin) return;
			const parsed = parseLocalized(ref.pathname);
			if (parsed && parsed.internal === '/products') {
				e.preventDefault();
				history.back();
			}
		} catch {
			// fall through to href
		}
	}
</script>

<svelte:head>
	<title>{p.name} — Cahaya Bahari 89</title>
	<meta name="description" content={p.description ?? p.name} />
	<meta property="og:title" content={p.name} />
	<meta property="og:description" content={p.description ?? p.name} />
	<link rel="canonical" href="{page.url.origin}{localize(`/products/${p.slug}`, locale.current)}" />
</svelte:head>

<section data-section="product-detail" class="content-wrap pb-6 pt-8">
	<a href={localize('/products', locale.current)} onclick={goBack} class="text-sm font-semibold text-muted underline hover:text-ink">&larr; {t().detail.back}</a>

	<div class="mt-6 grid items-start gap-6 lg:grid-cols-2">
		<div>
			{#if gallery.length && gallery[Math.min(selected, gallery.length - 1)]?.url}
				{@const current = gallery[Math.min(selected, gallery.length - 1)]}
				<div
					role="region"
					aria-roledescription="carousel"
					aria-label={p.name}
					aria-live="polite"
					class="overflow-hidden rounded-card border border-line bg-surface shadow-card"
				>
					<button type="button" onclick={openGallery} aria-label={`${t().detail.viewLarger}: ${p.name}`} class="block w-full cursor-zoom-in">
						<img src={current.url} alt={current.alt ?? p.name} class="aspect-[4/3] w-full object-cover" loading="eager" fetchpriority="high" />
					</button>
				</div>
				{#if gallery.length > 1}
					<div class="mt-3 flex gap-3 overflow-x-auto pb-1" role="tablist" aria-label="Product images">
						{#each gallery as img, i}
							<button
								type="button"
								role="tab"
								id={`thumb-${i}`}
								aria-selected={i === selected}
								aria-label={`Image ${i + 1}`}
								onclick={() => (selected = i)}
								onkeydown={(e) => thumbKeys(e, i)}
								class="w-24 shrink-0 overflow-hidden rounded-lg border-2 transition {i === selected ? 'border-brand' : 'border-line opacity-70 hover:opacity-100'}"
							>
								{#if img.url}
									<img src={img.url} alt="" class="aspect-[4/3] w-full object-cover" loading="lazy" />
								{:else}
									<PhotoPlaceholder label={`${i + 1}`} aspect="aspect-[4/3]" rounded={false} />
								{/if}
							</button>
						{/each}
					</div>
				{/if}
			{:else}
				<PhotoPlaceholder label={p.name} aspect="aspect-[4/3]" />
			{/if}
		</div>

		<div use:reveal>
			{#if p.category}
				<a href={localize(`/products?cat=${p.category.slug}`, locale.current)} class="inline-block rounded-full bg-accent-soft px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-accent-strong">{p.category.name}</a>
			{/if}
			<h1 class="mt-3 font-display text-2xl font-bold tracking-tight md:text-3xl">{p.name}</h1>
			<p class="mt-2 font-display text-base font-bold text-brand md:text-xl">Rp {idr(p.price)}</p>
			{#if reviewCount > 0}
				<a href="#reviews" class="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-ink">
					<span class="text-amber-500" aria-hidden="true">★</span>
					<span>{reviewAvg.toFixed(1)}</span>
					<span aria-hidden="true">·</span>
					<span>{reviewCount} {t().detail.reviews}</span>
				</a>
			{/if}
			<p class="mt-4 whitespace-pre-line leading-relaxed text-muted">{p.description ?? t().detail.noDesc}</p>

			<div class="mt-5 flex items-center gap-3">
				<div class="flex items-center gap-1 rounded-full border border-line">
					<button onclick={() => qty = Math.max(1, qty - 1)} class="px-3 py-2 text-sm font-bold text-muted transition hover:text-brand">−</button>
					<span class="min-w-[2rem] text-center text-sm font-bold">{qty}</span>
					<button onclick={() => qty++} class="px-3 py-2 text-sm font-bold text-muted transition hover:text-brand">+</button>
				</div>
			</div>
			<div class="mt-3 flex flex-wrap gap-3">
				<button onclick={addToCart} class="rounded-full bg-accent px-4 py-2 font-bold text-accent-ink transition hover:brightness-110 {justAdded ? 'animate-pop' : ''}">{t().cart.addToCart}</button>
				<a href={waLink} target="_blank" rel="noreferrer" class="rounded-full bg-brand px-4 py-2 font-bold text-brand-ink transition hover:brightness-110">{t().cart.orderViaWhatsApp}</a>
			</div>

			<div class="mt-6 overflow-hidden rounded-card border border-line">
				<h2 class="border-b border-line bg-band px-4 py-2.5 text-sm font-bold uppercase tracking-[0.12em]">{t().detail.specs}</h2>
				<dl class="divide-y divide-line text-sm">
					<div class="flex justify-between gap-4 px-4 py-2.5"><dt class="text-muted">SKU</dt><dd class="font-semibold">{p.sku ?? '-'}</dd></div>
					<div class="flex justify-between gap-4 px-4 py-2.5"><dt class="text-muted">{t().detail.category}</dt><dd class="font-semibold">{p.category?.name ?? '-'}</dd></div>
				</dl>
			</div>
		</div>
	</div>

	<div id="reviews" class="mt-10 scroll-mt-24">
		<h2 class="font-display text-xl font-bold md:text-2xl">{t().detail.reviews}</h2>

		{#if reviewCount > 0}
			<div class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={t().detail.reviews}>
				<a
					href={reviewHref(null)}
					aria-current={reviewRating === 0 ? 'page' : undefined}
					class="rounded-full border px-3 py-1.5 text-xs font-bold transition {reviewRating === 0 ? 'border-brand bg-brand text-brand-ink' : 'border-line bg-surface hover:border-brand'}"
				>{t().detail.reviewsAll} ({reviewCount})</a>
				{#each [5, 4, 3, 2, 1] as n}
					<a
						href={reviewHref(n)}
						aria-current={reviewRating === n ? 'page' : undefined}
						class="rounded-full border px-3 py-1.5 text-xs font-bold transition {reviewRating === n ? 'border-brand bg-brand text-brand-ink' : 'border-line bg-surface hover:border-brand'}"
					>{n}★ ({ratingCount(n)})</a>
				{/each}
			</div>
		{/if}

		{#if reviewData.data.length === 0}
			<p class="mt-3 rounded-card border border-dashed border-line p-6 text-sm text-muted">{reviewRating ? t().detail.reviewsEmptyFiltered : t().detail.reviewsEmpty}</p>
			{#if reviewRating}
				<a href={reviewHref(null)} class="mt-3 inline-block text-sm font-semibold text-brand underline">{t().detail.reviewsAll}</a>
			{/if}
		{:else}
			<div class="mt-4 grid gap-3">
				{#each reviewData.data as r (r.id)}
					<article class="rounded-card border border-line bg-surface p-4 shadow-card">
						<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
							<span class="font-semibold">{r.authorName}</span>
							<span class="text-amber-500" aria-label={`${r.rating} / 5`}>{'★'.repeat(Math.min(5, Math.max(0, r.rating)))}<span class="text-muted/30">{'★'.repeat(Math.max(0, 5 - r.rating))}</span></span>
							{#if r.reviewedAt}
								<span class="text-xs text-muted">{t().detail.reviewedOn} {fmtReviewDate(r.reviewedAt)}</span>
							{/if}
						</div>
						<p class="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{r.body}</p>
						<div class="mt-3">
							{#if r.source !== 'manual'}
								{@const url = safeUrl(r.sourceUrl)}
								{#if url}
									<a href={url} target="_blank" rel="noreferrer noopener" class="inline-block rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-strong hover:underline">{sourceLabel(r.source)}</a>
								{:else}
									<span class="inline-block rounded-full bg-accent-soft px-2.5 py-1 text-xs font-bold text-accent-strong">{sourceLabel(r.source)}</span>
								{/if}
							{/if}
						</div>
					</article>
				{/each}
			</div>

			{#if reviewPageCount > 1}
				<nav class="mt-5 flex flex-wrap items-center justify-center gap-3" aria-label={t().detail.reviews}>
					{#if reviewPage > 1}
						<a href={reviewHref(reviewRating || null, reviewPage - 1)} rel="prev" class="rounded-full border border-line bg-surface px-4 py-2 text-sm font-bold transition hover:border-brand">{t().katalog.prev}</a>
					{:else}
						<span aria-disabled="true" class="pointer-events-none rounded-full border border-line px-4 py-2 text-sm font-bold opacity-40">{t().katalog.prev}</span>
					{/if}
					<span class="text-sm text-muted">{t().katalog.page} {reviewPage} {t().katalog.of} {reviewPageCount}</span>
					{#if reviewPage < reviewPageCount}
						<a href={reviewHref(reviewRating || null, reviewPage + 1)} rel="next" class="rounded-full border border-line bg-surface px-4 py-2 text-sm font-bold transition hover:border-brand">{t().katalog.next}</a>
					{:else}
						<span aria-disabled="true" class="pointer-events-none rounded-full border border-line px-4 py-2 text-sm font-bold opacity-40">{t().katalog.next}</span>
					{/if}
				</nav>
			{/if}
		{/if}
	</div>

	{#if (data.related as any[]).length}
		<div class="mt-10">
			<h2 class="font-display text-xl font-bold md:text-2xl">{t().detail.related}</h2>
			<div class="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
				{#each data.related as r}
					<ProductCard product={r} />
				{/each}
			</div>
		</div>
	{/if}
</section>
