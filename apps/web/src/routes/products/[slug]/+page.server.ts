import type { PageServerLoad } from './$types';
import { error, redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params, fetch, url }) => {
	const apiUrl = `/api/products/${params.slug}`;
	const res = await fetch(apiUrl);
	if (res.status === 301 || res.status === 308) {
		// Renamed slug: the API points at the current slug URL. SvelteKit's
		// server fetch does not follow same-origin redirects, so translate
		// the API Location into a page-level 301 for the browser + SEO.
		const loc = new URL(res.headers.get('location') ?? '', url.origin);
		const newSlug = loc.pathname.split('/').filter(Boolean).pop() ?? params.slug;
		const path = url.pathname.split('/');
		path[path.length - 1] = newSlug;
		throw redirect(301, path.join('/') + url.search);
	}
	if (!res.ok) throw error(404, 'Product not found');
	const body = (await res.json()) as { data: { categoryId?: number | null; category?: { slug: string } | null; slug: string } };
	const product = body.data;

	// The API 301s renamed slugs to the current one (fetch follows silently).
	// Detect it via res.url and surface a page-level 301 so the browser
	// address bar + SEO end up on the canonical URL.
	if (product.slug !== params.slug) {
		const path = url.pathname.split('/');
		path[path.length - 1] = product.slug;
		throw redirect(301, path.join('/') + url.search);
	}

	// Related: same category, exclude self
	let related: unknown[] = [];
	try {
		const cat = product.category?.slug;
		if (cat) {
			const r = await fetch(`/api/products?cat=${encodeURIComponent(cat)}&limit=4`);
			if (r.ok) {
				const data = (await r.json()) as { data: { slug: string }[] };
				related = (data.data ?? []).filter((p) => p.slug !== product.slug).slice(0, 3);
			}
		}
		if (!related.length) {
			const r = await fetch('/api/products?limit=4');
			if (r.ok) {
				const data = (await r.json()) as { data: { slug: string }[] };
				related = (data.data ?? []).filter((p) => p.slug !== product.slug).slice(0, 3);
			}
		}
	} catch {
		// non-fatal
	}

	// Approved reviews: 10 per page, optional rating filter. Summary stays global.
	const REVIEWS_PER_PAGE = 10;
	const ratingRaw = Number(url.searchParams.get('reviews_rating'));
	const reviewRating =
		Number.isInteger(ratingRaw) && ratingRaw >= 1 && ratingRaw <= 5 ? ratingRaw : 0;
	let reviewPage = Math.max(1, Math.floor(Number(url.searchParams.get('reviews_page')) || 1));

	type ReviewSummary = {
		data: {
			id: number;
			authorName: string;
			rating: number;
			body: string;
			source: 'manual' | 'shopee' | 'tokopedia';
			sourceUrl: string | null;
			reviewedAt: string | null;
			createdAt: string | null;
		}[];
		meta: {
			page: number;
			limit: number;
			total: number;
			average: number;
			reviewCount: number;
			distribution: Record<string, number>;
		};
	};
	let reviews: ReviewSummary = {
		data: [],
		meta: {
			page: 1,
			limit: REVIEWS_PER_PAGE,
			total: 0,
			average: 0,
			reviewCount: 0,
			distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
		}
	};

	async function fetchReviews(page: number): Promise<ReviewSummary | null> {
		const p = new URLSearchParams({ page: String(page), limit: String(REVIEWS_PER_PAGE) });
		if (reviewRating) p.set('rating', String(reviewRating));
		const r = await fetch(`/api/products/${encodeURIComponent(product.slug)}/reviews?${p.toString()}`);
		return r.ok ? ((await r.json()) as ReviewSummary) : null;
	}

	try {
		let data = await fetchReviews(reviewPage);
		if (data) {
			// Clamp an out-of-range page (stale link, deleted rows) to the last page.
			const pageCount = Math.max(1, Math.ceil(data.meta.total / REVIEWS_PER_PAGE));
			if (reviewPage > pageCount) {
				reviewPage = pageCount;
				data = (await fetchReviews(reviewPage)) ?? data;
			}
			reviews = data;
		}
	} catch {
		// non-fatal
	}

	const reviewPageCount = Math.max(1, Math.ceil(reviews.meta.total / REVIEWS_PER_PAGE));

	return { product, related, reviews, reviewPage, reviewRating, reviewPageCount };
};
