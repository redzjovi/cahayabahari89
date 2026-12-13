<script lang="ts">
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import User from '@lucide/svelte/icons/user';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import LogOut from '@lucide/svelte/icons/log-out';
	import { t, locale } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import { goto } from '$app/navigation';

	const sidebar = Sidebar.useSidebar();
	const email = $derived(adminSession.user?.email ?? '');
	const name = $derived(adminSession.user?.name ?? email.split('@')[0] ?? 'Admin');
	const initials = $derived((name || email).slice(0, 2).toUpperCase() || 'CB');

	function go(href: string) {
		sidebar.setOpenMobile(false);
		void goto(localize(href, locale.current));
	}

	async function logout() {
		await adminSession.logout();
	}
</script>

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
						<Avatar.Root class="size-8 rounded-lg">
							<Avatar.Fallback class="rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
								{initials}
							</Avatar.Fallback>
						</Avatar.Root>
						<span class="grid flex-1 text-left text-sm leading-tight">
							<span class="truncate font-semibold">{name}</span>
							<span class="truncate text-xs text-sidebar-foreground/70">{email}</span>
						</span>
						<ChevronsUpDown class="ms-auto size-4" />
					</Sidebar.MenuButton>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content
				side={sidebar.isMobile ? 'bottom' : 'right'}
				align="end"
				sideOffset={4}
				class="min-w-56"
			>
				<DropdownMenu.Label class="p-0 font-normal">
					<div class="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
						<Avatar.Root class="size-8 rounded-lg">
							<Avatar.Fallback class="rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
								{initials}
							</Avatar.Fallback>
						</Avatar.Root>
						<div class="grid flex-1 text-left text-sm leading-tight">
							<span class="truncate font-semibold">{name}</span>
							<span class="truncate text-xs text-muted-foreground">{email}</span>
						</div>
					</div>
				</DropdownMenu.Label>
				<DropdownMenu.Separator />
				<DropdownMenu.Item onSelect={() => go('/admin/profile')}>
					<User class="size-4" />
					{t().admin.profileTitle}
				</DropdownMenu.Item>
				<DropdownMenu.Item onSelect={() => go('/')}>
					<ExternalLink class="size-4" />
					{t().admin.backToSite}
				</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<DropdownMenu.Item variant="destructive" onSelect={() => void logout()}>
					<LogOut class="size-4" />
					{t().admin.logout}
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Sidebar.MenuItem>
</Sidebar.Menu>
