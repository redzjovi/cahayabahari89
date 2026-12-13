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

	const email = $derived(adminSession.user?.email ?? '');
	const initials = $derived(email.slice(0, 2).toUpperCase() || 'CB');
	const display = $derived(email.split('@')[0] || email);

	async function logout() {
		await adminSession.logout();
	}
</script>

<Sidebar.Menu>
	<Sidebar.MenuItem>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Sidebar.MenuButton size="lg" {...props} class="data-[state=open]:bg-sidebar-accent">
						<Avatar.Root class="size-8 rounded-lg">
							<Avatar.Fallback class="rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
								{initials}
							</Avatar.Fallback>
						</Avatar.Root>
						<span class="grid flex-1 text-left text-sm leading-tight">
							<span class="truncate font-semibold">{display}</span>
							<span class="truncate text-xs text-sidebar-foreground/70">{email}</span>
						</span>
						<ChevronsUpDown class="ms-auto size-4" />
					</Sidebar.MenuButton>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content side="top" align="end" sideOffset={6} class="min-w-56">
				<DropdownMenu.Item onSelect={() => goto(localize('/admin/profile', locale.current))}>
					<User class="size-4" />
					{t().admin.profileTitle}
				</DropdownMenu.Item>
				<DropdownMenu.Item onSelect={() => goto(localize('/', locale.current))}>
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
