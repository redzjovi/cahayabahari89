<script lang="ts">
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import FishMark from '$lib/components/FishMark.svelte';
	import AdminUserMenu from './AdminUserMenu.svelte';
	import { adminNavGroups, activeAdminHref } from './nav';
	import { locale, t } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';

	const sidebar = Sidebar.useSidebar();
	const groups = $derived(adminNavGroups());
	const active = $derived(activeAdminHref(page.url.pathname, locale.current));

	function go(href: string) {
		sidebar.setOpenMobile(false);
		void goto(localize(href, locale.current));
	}
</script>

<Sidebar.Root variant="inset" collapsible="icon">
	<Sidebar.Header>
		<Sidebar.Menu>
			<Sidebar.MenuItem>
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Sidebar.MenuButton
								size="lg"
								{...props}
								class="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
							>
								<span class="flex aspect-square size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
									<FishMark cls="size-4" />
								</span>
								<span class="grid flex-1 text-left text-sm leading-tight">
									<span class="truncate font-semibold">Cahaya Bahari</span>
									<span class="truncate text-xs text-sidebar-foreground/70">Admin</span>
								</span>
								<ChevronsUpDown class="ms-auto size-4" />
							</Sidebar.MenuButton>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content
						side={sidebar.isMobile ? 'bottom' : 'right'}
						align="start"
						sideOffset={4}
						class="min-w-56"
					>
						<DropdownMenu.Item onSelect={() => go('/admin/products')}>
							{t().admin.productsTitle}
						</DropdownMenu.Item>
						<DropdownMenu.Item onSelect={() => go('/')}>
							{t().admin.backToSite}
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</Sidebar.MenuItem>
		</Sidebar.Menu>
	</Sidebar.Header>

	<Sidebar.Content>
		{#each groups as group (group.key)}
			<Sidebar.Group>
				<Sidebar.GroupLabel>{group.title()}</Sidebar.GroupLabel>
				<Sidebar.GroupContent>
					<Sidebar.Menu>
						{#each group.items as item (item.href)}
							{@const ItemIcon = item.icon}
							<Sidebar.MenuItem>
								<Sidebar.MenuButton
									isActive={active === item.href}
									tooltipContent={item.label()}
								>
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
			</Sidebar.Group>
		{/each}
	</Sidebar.Content>

	<Sidebar.Footer>
		<AdminUserMenu />
	</Sidebar.Footer>
	<Sidebar.Rail />
</Sidebar.Root>
