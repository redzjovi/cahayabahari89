<script lang="ts">
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import * as Collapsible from '$lib/components/ui/collapsible/index.js';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import FishMark from '$lib/components/FishMark.svelte';
	import AdminUserMenu from './AdminUserMenu.svelte';
	import { adminNavGroups, activeAdminHref, type AdminNavGroup } from './nav';
	import { locale, t } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { page } from '$app/state';
	import { browser } from '$app/environment';
	import { onMount } from 'svelte';

	const STORAGE_KEY = 'cb89-admin-groups';
	const sidebar = Sidebar.useSidebar();

	const groups = $derived(adminNavGroups());
	const active = $derived(activeAdminHref(page.url.pathname, locale.current));

	// Collapsed groups, keyed by the group's first item href (locale-stable).
	let collapsed = $state<Record<string, boolean>>({});

	function groupKey(group: AdminNavGroup): string {
		return group.items[0]?.href ?? '';
	}

	function isCollapsed(key: string): boolean {
		return collapsed[key] === true;
	}

	function setCollapsed(key: string, value: boolean) {
		collapsed = { ...collapsed, [key]: value };
		if (browser) {
			try {
				localStorage.setItem(STORAGE_KEY, JSON.stringify(collapsed));
			} catch {
				// ignore (private mode)
			}
		}
	}

	onMount(() => {
		if (!browser) return;
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (raw) collapsed = (JSON.parse(raw) as Record<string, boolean>) ?? {};
		} catch {
			// ignore (private mode / corrupt value)
		}
	});

	// The active page's group always opens.
	$effect(() => {
		const current = active;
		if (!current) return;
		const group = groups.find((g) => g.items.some((i) => i.href === current));
		if (!group) return;
		const key = groupKey(group);
		if (key && collapsed[key]) setCollapsed(key, false);
	});
</script>

<Sidebar.Root variant="inset" collapsible="icon">
	<Sidebar.Header>
		<Sidebar.Menu>
			<Sidebar.MenuItem>
				<Sidebar.MenuButton size="lg" class="data-[state=open]:bg-sidebar-accent">
					{#snippet child({ props })}
						<a href={localize('/admin/products', locale.current)} {...props}>
							<span class="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
								<FishMark cls="size-5" />
							</span>
							<span class="grid flex-1 text-left text-sm leading-tight">
								<span class="truncate font-semibold">Cahaya Bahari</span>
								<span class="truncate text-xs text-sidebar-foreground/70">Admin</span>
							</span>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		</Sidebar.Menu>
	</Sidebar.Header>

	<Sidebar.Content>
		{#each groups as group (groupKey(group))}
			{@const key = groupKey(group)}
			{@const Icon = group.icon}
			<Collapsible.Root
				open={!isCollapsed(key)}
				onOpenChange={(open) => setCollapsed(key, !open)}
				class="group/collapsible"
			>
				<Sidebar.Group>
					<Sidebar.GroupLabel>
						{#snippet child({ props })}
							<Collapsible.Trigger {...props}>
								<Icon class="size-4" />
								<span>{group.title()}</span>
								<ChevronDown class="ms-auto transition-transform group-data-[state=open]/collapsible:rotate-180" />
							</Collapsible.Trigger>
						{/snippet}
					</Sidebar.GroupLabel>
					<Collapsible.Content>
						<Sidebar.GroupContent>
							<Sidebar.Menu>
								{#each group.items as item (item.href)}
									{@const ItemIcon = item.icon}
									<Sidebar.MenuItem>
										<Sidebar.MenuButton isActive={active === item.href} tooltipContent={item.label()}>
											{#snippet child({ props })}
												<a
													href={localize(item.href, locale.current)}
													{...props}
													onclick={() => sidebar.setOpenMobile(false)}
												>
													<ItemIcon class="size-4" />
													<span>{item.label()}</span>
												</a>
											{/snippet}
										</Sidebar.MenuButton>
									</Sidebar.MenuItem>
								{/each}
							</Sidebar.Menu>
						</Sidebar.GroupContent>
					</Collapsible.Content>
				</Sidebar.Group>
			</Collapsible.Root>
		{/each}
	</Sidebar.Content>

	<Sidebar.Footer>
		<AdminUserMenu />
	</Sidebar.Footer>
	<Sidebar.Rail />
</Sidebar.Root>
