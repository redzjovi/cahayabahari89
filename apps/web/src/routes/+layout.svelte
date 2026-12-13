<script lang="ts">
	import favicon from '$lib/assets/favicon.svg';
	import ThemePicker from '$lib/components/ThemePicker.svelte';
	import LangToggle from '$lib/components/LangToggle.svelte';
	import FishMark from '$lib/components/FishMark.svelte';
	import ImageLightbox from '$lib/components/ImageLightbox.svelte';
	import { t, locale } from '$lib/locale.svelte';
	import { localize, parseLocalized } from '$lib/routes';
	import { cartQty } from '$lib/cart.svelte';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { theme } from '$lib/theme.svelte';
	import '../app.css';

	let { children, data } = $props();
	let menuOpen = $state(false);
	let cartPulse = $state(false);
	let showTop = $state(false);

	$effect(() => {
		const onScroll = () => {
			showTop = window.scrollY > 400;
		};
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	});

	let prevCartQty = $cartQty;
	$effect(() => {
		if ($cartQty > prevCartQty) {
			cartPulse = true;
			setTimeout(() => (cartPulse = false), 400);
		}
		prevCartQty = $cartQty;
	});

	// URL (via +layout.server.ts) is the locale source of truth.
	// Direct assignment runs synchronously during each SSR render pass
	// (single-threaded: assignment + render are atomic per request).
	// The $effect below handles client-side navs, persistence, <html lang>.
	// svelte-check may warn that this captures data's initial value — intended.
	// svelte-ignore state_referenced_locally
	locale.current = data.locale;
	$effect(() => {
		locale.set(data.locale);
	});

	const isAdmin = $derived.by(() => {
		const parsed = parseLocalized(page.url.pathname);
		const internal = parsed ? parsed.internal : page.url.pathname;
		return internal === '/admin' || internal.startsWith('/admin/');
	});

	onMount(() => {
		if (!isAdmin) theme.init();
	});

	const alternates = $derived.by(() => {
		const parsed = parseLocalized(page.url.pathname);
		const internal = parsed ? parsed.internal : page.url.pathname;
		return {
			en: page.url.origin + localize(internal + page.url.search, 'en'),
			id: page.url.origin + localize(internal + page.url.search, 'id')
		};
	});

	// CMS menus (ID fallback handled server-side). Empty DB -> hardcoded defaults.
	function resolveMenuHref(href: string, loc: 'en' | 'id'): string {
		if (/^https?:\/\//i.test(href)) return href;
		return localize(href.startsWith('/') ? href : '/' + href, loc);
	}
	const headerMenus = $derived.by(() => {
		const rows = data.menus?.header ?? [];
		if (rows.length) return rows;
		return [
			{ label: t().nav.products, href: localize('/products', data.locale), external: false },
			{ label: t().nav.about, href: localize('/about', data.locale), external: false },
			{ label: t().nav.contact, href: localize('/contact', data.locale), external: false }
		];
	});
	const footerTagline = $derived(
		(data.sections as Record<string, { body?: string | null }>)?.['footer.tagline']?.body?.trim() || t().footer.tagline
	);
	const socialMenus = $derived((data.menus?.social ?? []) as { label: string; href: string; external: boolean }[]);

	const DEFAULT_FAVICON = favicon;
	const brandLogo = $derived((data.brand?.logoUrl ?? '').trim());
	const faviconHref = $derived((data.brand?.faviconUrl ?? '').trim() || DEFAULT_FAVICON);
	let logoFailed = $state(false);
	$effect(() => {
		if (brandLogo !== null) logoFailed = false;
	});
</script>

<svelte:head>
	<link rel="icon" href={faviconHref} />
	<link rel="alternate" hreflang="en" href={alternates.en} />
	<link rel="alternate" hreflang="id" href={alternates.id} />
	<link rel="alternate" hreflang="x-default" href={alternates.id} />
</svelte:head>

{#if !isAdmin}
<header class="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
	<nav class="content-wrap flex items-center justify-between gap-3 py-3">
		<button
			type="button"
			class="rounded-lg border border-line p-1.5 md:hidden"
			aria-label="Menu"
			aria-expanded={menuOpen}
			onclick={() => (menuOpen = !menuOpen)}
		>
			<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
				<path d="M4 6h16M4 12h16M4 18h16" stroke-linecap="round" stroke-linejoin="round"/>
			</svg>
		</button>
		<a href={localize('/', data.locale)} class="flex items-center gap-2 text-sm font-extrabold tracking-tight md:text-lg md:flex-1">
			{#if brandLogo && !logoFailed}
				<img
					src={brandLogo}
					alt="Cahaya Bahari 89"
					class="h-8 w-auto md:h-10 mix-blend-multiply"
					onerror={() => (logoFailed = true)}
				/>
			{:else}
				<FishMark cls="h-5 w-5 text-accent-strong md:h-7 md:w-7" />
				Cahaya Bahari 89
			{/if}
		</a>
		<div class="hidden items-center gap-5 text-sm font-semibold md:flex">
			{#each headerMenus as m}
				<a
					href={m.external ? m.href : resolveMenuHref(m.href, data.locale)}
					target={m.external ? '_blank' : undefined}
					rel={m.external ? 'noreferrer' : undefined}
					class="hover:text-brand"
				>{m.label}</a>
			{/each}
		</div>
		<div class="hidden items-center justify-end gap-2 md:flex md:flex-1">
			<a href={localize('/cart', data.locale)} class="flex items-center gap-2 rounded-full border border-line px-3 py-1.5 font-bold transition hover:border-brand hover:text-brand {cartPulse ? 'animate-cart-pulse' : ''}">
				<svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
					<path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17M17 13v4a2 2 0 11-4 0v-4M9 19a2 2 0 102 2 2 2 0 10-2-2z" stroke-linecap="round" stroke-linejoin="round"/>
				</svg>
				<span class="text-sm">{$cartQty}</span>
			</a>
			<!-- <ThemePicker /> -->
		</div>
		<a href={localize('/cart', data.locale)} class="relative rounded-lg border border-line p-1.5 md:hidden {cartPulse ? 'animate-cart-pulse' : ''}" aria-label="Cart">
			<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
				<path d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17M17 13v4a2 2 0 11-4 0v-4M9 19a2 2 0 102 2 2 2 0 10-2-2z" stroke-linecap="round" stroke-linejoin="round"/>
			</svg>
			{#if $cartQty > 0}
				<span class="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-brand text-[9px] text-brand-ink font-bold">{$cartQty > 99 ? '99+' : $cartQty}</span>
			{/if}
		</a>
	</nav>
</header>
{#if menuOpen}
	<button type="button" aria-label="Close menu" class="fixed inset-0 z-40 cursor-default bg-black/40 backdrop-blur-sm md:hidden" onclick={() => (menuOpen = false)}></button>
{/if}
<aside class="fixed top-0 left-0 bottom-0 z-50 flex w-64 flex-col border-r border-line bg-bg/95 backdrop-blur transition-transform duration-200 md:hidden" class:translate-x-0={menuOpen} class:-translate-x-full={!menuOpen}>
	<div class="flex flex-col gap-1 p-3">
		{#each headerMenus as m}
			<a
				href={m.external ? m.href : resolveMenuHref(m.href, data.locale)}
				target={m.external ? '_blank' : undefined}
				rel={m.external ? 'noreferrer' : undefined}
				onclick={() => (menuOpen = false)}
				class="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-band"
			>
				<span class="text-sm font-semibold">{m.label}</span>
			</a>
		{/each}
	</div>
</aside>
{/if}

<main>
	{@render children()}
</main>

<button onclick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} class="fixed bottom-6 right-6 z-20 hidden h-10 w-10 items-center justify-center rounded-full border border-line bg-surface shadow-card transition-opacity duration-200 hover:border-brand hover:text-brand md:flex" class:opacity-0={!showTop} class:pointer-events-none={!showTop} class:opacity-100={showTop} aria-label="Scroll to top">
	<svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 15l-6-6-6 6" stroke-linecap="round" stroke-linejoin="round" /></svg>
</button>

{#if !isAdmin}
<footer class="mt-16 bg-brand text-brand-ink">
	<div class="content-wrap grid gap-8 py-8 sm:grid-cols-2">
		<div>
			<span class="flex items-center gap-2 text-sm font-extrabold md:text-lg">
				<FishMark cls="h-5 w-5 text-accent md:h-6 md:w-6" />
				Cahaya Bahari 89
			</span>
			<p class="mt-3 whitespace-pre-line text-xs opacity-80 md:text-sm">{footerTagline}</p>
		</div>
		<div>
			<h4 class="text-xs font-bold uppercase tracking-[0.14em] opacity-70 md:text-sm">{t().footer.follow}</h4>
			<!-- TODO: replace placeholder URLs below with real social profile URLs -->
			<div class="mt-3 flex gap-2.5">
				{#if socialMenus.length}
					{#each socialMenus as s}
						<a href={s.href} target="_blank" rel="noreferrer" aria-label={s.label} title={s.label} class="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 transition hover:border-accent hover:text-accent md:h-10 md:w-10">
							{#if s.label.toLowerCase().includes('face')}
								<svg viewBox="0 0 24 24" class="h-3.5 w-3.5 md:h-4.5 md:w-4.5" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5V11H8.5v3H11v7h2.5Z" /></svg>
							{:else if s.label.toLowerCase().includes('insta')}
								<svg viewBox="0 0 24 24" class="h-3.5 w-3.5 md:h-4.5 md:w-4.5" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5" /><circle cx="12" cy="12" r="3.5" /><circle cx="17" cy="7" r="1.2" fill="currentColor" stroke="none" /></svg>
							{:else if s.label.toLowerCase().includes('tube') || s.label.toLowerCase().includes('you')}
								<svg viewBox="0 0 24 24" class="h-3.5 w-3.5 md:h-4.5 md:w-4.5" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="3.5" /><path d="M10.5 9.8v4.4L14.5 12l-4-2.2Z" fill="currentColor" stroke="none" /></svg>
							{:else if s.label.toLowerCase().includes('tik')}
								<svg viewBox="0 0 24 24" class="h-3.5 w-3.5 md:h-4.5 md:w-4.5" fill="currentColor" aria-hidden="true"><path d="M15.5 4v9.8c0 2.5-1.9 4.2-4.2 4.2-2.2 0-4-1.7-4-3.9 0-2.1 1.7-3.8 3.9-3.8.3 0 .7 0 1 .1v2.6c-.3-.1-.6-.2-1-.2-.8 0-1.4.6-1.4 1.3 0 .8.6 1.4 1.5 1.4.9 0 1.6-.7 1.6-1.7V4h2.6Z" /></svg>
							{:else}
								<svg viewBox="0 0 24 24" class="h-3.5 w-3.5 md:h-4.5 md:w-4.5" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 14a5 5 0 007.1 0l2-2a5 5 0 00-7.1-7.1l-1 1M14 10a5 5 0 00-7.1 0l-2 2a5 5 0 007.1 7.1l1-1" stroke-linecap="round" stroke-linejoin="round"/></svg>
							{/if}
						</a>
					{/each}
				{:else}
				<a href="https://www.facebook.com/cahayabahari89" target="_blank" rel="noreferrer" aria-label="Facebook" title="Facebook" class="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 transition hover:border-accent hover:text-accent md:h-10 md:w-10">
					<svg viewBox="0 0 24 24" class="h-3.5 w-3.5 md:h-4.5 md:w-4.5" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-7h2.4l.4-3h-2.8V9.1c0-.9.3-1.5 1.6-1.5h1.3V4.9c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5V11H8.5v3H11v7h2.5Z" /></svg>
				</a>
				<a href="https://www.instagram.com/cahayabahari89" target="_blank" rel="noreferrer" aria-label="Instagram" title="Instagram" class="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 transition hover:border-accent hover:text-accent md:h-10 md:w-10">
					<svg viewBox="0 0 24 24" class="h-3.5 w-3.5 md:h-4.5 md:w-4.5" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4.5" /><circle cx="12" cy="12" r="3.5" /><circle cx="17" cy="7" r="1.2" fill="currentColor" stroke="none" /></svg>
				</a>
				<a href="https://www.youtube.com/@cahayabahari89" target="_blank" rel="noreferrer" aria-label="YouTube" title="YouTube" class="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 transition hover:border-accent hover:text-accent md:h-10 md:w-10">
					<svg viewBox="0 0 24 24" class="h-3.5 w-3.5 md:h-4.5 md:w-4.5" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="3.5" /><path d="M10.5 9.8v4.4L14.5 12l-4-2.2Z" fill="currentColor" stroke="none" /></svg>
				</a>
				<a href="https://www.tiktok.com/@cahayabahari89" target="_blank" rel="noreferrer" aria-label="TikTok" title="TikTok" class="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 transition hover:border-accent hover:text-accent md:h-10 md:w-10">
					<svg viewBox="0 0 24 24" class="h-3.5 w-3.5 md:h-4.5 md:w-4.5" fill="currentColor" aria-hidden="true"><path d="M15.5 4v9.8c0 2.5-1.9 4.2-4.2 4.2-2.2 0-4-1.7-4-3.9 0-2.1 1.7-3.8 3.9-3.8.3 0 .7 0 1 .1v2.6c-.3-.1-.6-.2-1-.2-.8 0-1.4.6-1.4 1.3 0 .8.6 1.4 1.5 1.4.9 0 1.6-.7 1.6-1.7V4h2.6Z" /></svg>
				</a>
				{/if}
			</div>
		</div>
	</div>
	<div class="border-t border-white/15">
		<div class="content-wrap flex flex-wrap items-center justify-between gap-2 py-4 text-xs opacity-70">
			<span>© {new Date().getFullYear()} Cahaya Bahari 89 — {t().footer.rights}</span>
			<div class="flex items-center gap-2">
				<LangToggle />
				<span>SvelteKit + Hono on Cloudflare</span>
			</div>
		</div>
	</div>
</footer>
{/if}
<ImageLightbox />
