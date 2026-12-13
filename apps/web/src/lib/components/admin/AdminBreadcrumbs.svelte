<script lang="ts">
	import * as Breadcrumb from '$lib/components/ui/breadcrumb/index.js';
	import { page } from '$app/state';
	import { locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminBreadcrumb, activeAdminHref } from './nav';

	const crumb = $derived(adminBreadcrumb(page.url.pathname, locale.current));
	const active = $derived(activeAdminHref(page.url.pathname, locale.current));
</script>

<Breadcrumb.Root>
	<Breadcrumb.List>
		<Breadcrumb.Item>
			<Breadcrumb.Link href={localize('/admin/products', locale.current)}>Admin</Breadcrumb.Link>
		</Breadcrumb.Item>
		{#if crumb}
			<Breadcrumb.Separator />
			<Breadcrumb.Item class="hidden md:inline-flex">
				<span>{crumb.group}</span>
			</Breadcrumb.Item>
			<Breadcrumb.Separator class="hidden md:inline-flex" />
			{#if crumb.leaf}
				<Breadcrumb.Item class="hidden md:inline-flex">
					<Breadcrumb.Link href={localize(active, locale.current)}>{crumb.item}</Breadcrumb.Link>
				</Breadcrumb.Item>
				<Breadcrumb.Separator />
				<Breadcrumb.Item>
					<Breadcrumb.Page>{crumb.leaf}</Breadcrumb.Page>
				</Breadcrumb.Item>
			{:else}
				<Breadcrumb.Item>
					<Breadcrumb.Page>{crumb.item}</Breadcrumb.Page>
				</Breadcrumb.Item>
			{/if}
		{/if}
	</Breadcrumb.List>
</Breadcrumb.Root>
