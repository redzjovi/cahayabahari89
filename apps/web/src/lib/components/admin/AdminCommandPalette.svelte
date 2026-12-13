<script lang="ts">
	import * as Command from '$lib/components/ui/command/index.js';
	import { adminNavGroups } from './nav';
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';
	import User from '@lucide/svelte/icons/user';
	import ExternalLink from '@lucide/svelte/icons/external-link';

	let { open = $bindable(false) } = $props();

	function run(href: string) {
		open = false;
		void goto(localize(href, locale.current));
	}

	function onKeydown(event: KeyboardEvent) {
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
			event.preventDefault();
			open = !open;
		}
	}
</script>

<svelte:window onkeydown={browser ? onKeydown : undefined} />

<Command.Dialog bind:open title={t().admin.search} description={t().admin.search}>
	<Command.Input placeholder={t().admin.search} />
	<Command.List>
		<Command.Empty>{t().admin.noResults}</Command.Empty>
		{#each adminNavGroups() as group (group.key)}
			<Command.Group heading={group.title()}>
				{#each group.items as item (item.href)}
					{@const Icon = item.icon}
					<Command.Item onSelect={() => run(item.href)}>
						<Icon class="size-4" />
						<span>{item.label()}</span>
					</Command.Item>
				{/each}
			</Command.Group>
		{/each}
		<Command.Separator />
		<Command.Group heading={t().admin.profileTitle}>
			<Command.Item onSelect={() => run('/admin/profile')}>
				<User class="size-4" />
				<span>{t().admin.profileTitle}</span>
			</Command.Item>
			<Command.Item onSelect={() => run('/')}>
				<ExternalLink class="size-4" />
				<span>{t().admin.backToSite}</span>
			</Command.Item>
		</Command.Group>
	</Command.List>
</Command.Dialog>
