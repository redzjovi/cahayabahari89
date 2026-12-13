<script lang="ts">
	import { adminSession } from '$lib/admin-session.svelte';
	import { t } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import LangToggle from '$lib/components/LangToggle.svelte';
	import FishMark from '$lib/components/FishMark.svelte';
	import AdminSidebar from '$lib/components/admin/AdminSidebar.svelte';
	import AdminBreadcrumbs from '$lib/components/admin/AdminBreadcrumbs.svelte';
	import AdminCommandPalette from '$lib/components/admin/AdminCommandPalette.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { theme } from '$lib/theme.svelte';
	import { QueryClientProvider } from '@tanstack/svelte-query';
	import { queryClient } from '$lib/queryClient';
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import { Separator } from '$lib/components/ui/separator/index.js';
	import { Toaster } from '$lib/components/ui/sonner/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Kbd } from '$lib/components/ui/kbd/index.js';
	import Search from '@lucide/svelte/icons/search';

	let { children, data } = $props();
	let checked = $state(false);
	let authed = $state(false);
	let commandOpen = $state(false);

	const isLogin = $derived(page.url.pathname.endsWith('/login'));

	onMount(async () => {
		if (browser) document.documentElement.dataset.theme = 'admin';
		adminSession.init();
		authed = await adminSession.refresh();
		if (!authed && !isLogin) await goto(localize('/admin/login', data.locale));
		if (authed && isLogin) await goto(localize('/admin/users', data.locale));
		checked = true;
	});

	onDestroy(() => {
		if (browser) theme.restore();
	});
</script>

{#if isLogin}
	<!-- Login is public: SSR the form immediately, no session wait. -->
	<div class="border-b border-line bg-band">
		<div class="content-wrap flex flex-wrap items-center gap-3 py-3">
			<span class="flex items-center gap-2 font-extrabold">
				<FishMark cls="h-5 w-5 text-accent-strong" />
				Admin
			</span>
			<span class="ml-auto"><LangToggle /></span>
		</div>
	</div>
	{@render children()}
{:else if !checked}
	<div class="px-4 py-16 text-center text-muted-foreground">…</div>
{:else if !authed}
	<div class="px-4 py-16 text-center text-muted-foreground">{t().admin.loadFail}</div>
{:else}
	<Sidebar.Provider style="--sidebar-width: 17rem; --header-height: 4rem">
		<AdminSidebar />
		<Sidebar.Inset>
			<header
				class="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-background px-4"
			>
				<Sidebar.Trigger variant="outline" class="max-md:scale-125" />
				<Separator orientation="vertical" class="h-6" />
				<AdminBreadcrumbs />
				<div class="ms-auto flex items-center gap-2">
					<Button
						variant="outline"
						size="sm"
						class="h-8 gap-2 text-muted-foreground"
						onclick={() => (commandOpen = true)}
					>
						<Search class="size-4" />
						<span class="hidden lg:inline">{t().admin.search}</span>
						<Kbd class="hidden lg:inline-flex">⌘K</Kbd>
					</Button>
					<LangToggle />
				</div>
			</header>
			<div class="min-w-0 flex-1 bg-admin">
				<QueryClientProvider client={queryClient}>
					{@render children()}
				</QueryClientProvider>
			</div>
		</Sidebar.Inset>
	</Sidebar.Provider>
	<Toaster position="top-right" richColors theme="light" />
	<AdminCommandPalette bind:open={commandOpen} />
{/if}
