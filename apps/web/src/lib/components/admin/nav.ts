import type { Component } from 'svelte';
import Package from '@lucide/svelte/icons/package';
import Star from '@lucide/svelte/icons/star';
import Tags from '@lucide/svelte/icons/tags';
import MessageSquare from '@lucide/svelte/icons/message-square';
import FileText from '@lucide/svelte/icons/file-text';
import MenuIcon from '@lucide/svelte/icons/menu';
import Inbox from '@lucide/svelte/icons/inbox';
import Users from '@lucide/svelte/icons/users';
import ShieldCheck from '@lucide/svelte/icons/shield-check';
import KeyRound from '@lucide/svelte/icons/key-round';
import Settings from '@lucide/svelte/icons/settings';
import { t } from '$lib/locale.svelte';
import type { Locale } from '$lib/locale.svelte';
import { localize } from '$lib/routes';
import { adminSession } from '$lib/admin-session.svelte';

export type AdminNavItem = { href: string; label: () => string; icon: Component };

export type AdminNavGroup = {
	key: 'store' | 'content' | 'leads' | 'system';
	title: () => string;
	icon: Component;
	items: AdminNavItem[];
};

type RawItem = AdminNavItem & { show: boolean };
type RawGroup = Omit<AdminNavGroup, 'items'> & { items: RawItem[] };

/** Admin navigation, filtered by the current user's permissions. */
export function adminNavGroups(): AdminNavGroup[] {
	const all: RawGroup[] = [
		{
			key: 'store',
			title: () => t().admin.groupStore,
			icon: Package,
			items: [
				{ href: '/admin/products', label: () => t().admin.productsTitle, icon: Package, show: adminSession.can('products.write') },
				{ href: '/admin/featured', label: () => t().admin.featuredTitle, icon: Star, show: adminSession.can('products.write') },
				{ href: '/admin/categories', label: () => t().admin.categoriesTitle, icon: Tags, show: adminSession.can('categories.write') },
				{ href: '/admin/reviews', label: () => t().admin.reviewsTitle, icon: MessageSquare, show: adminSession.can('reviews.read') }
			]
		},
		{
			key: 'content',
			title: () => t().admin.groupContent,
			icon: FileText,
			items: [
				{ href: '/admin/menus', label: () => t().admin.menusTitle, icon: MenuIcon, show: adminSession.can('content.manage') },
				{ href: '/admin/content', label: () => t().admin.contentTitle, icon: FileText, show: adminSession.can('content.manage') }
			]
		},
		{
			key: 'leads',
			title: () => t().admin.groupLeads,
			icon: Inbox,
			items: [{ href: '/admin/leads', label: () => t().admin.leads, icon: Inbox, show: adminSession.can('leads.read') }]
		},
		{
			key: 'system',
			title: () => t().admin.groupSystem,
			icon: Settings,
			items: [
				{ href: '/admin/users', label: () => t().admin.users, icon: Users, show: adminSession.can('users.manage') },
				{ href: '/admin/roles', label: () => t().admin.roles, icon: ShieldCheck, show: adminSession.can('roles.manage') },
				{ href: '/admin/permissions', label: () => t().admin.permissionsTitle, icon: KeyRound, show: adminSession.can('roles.manage') }
			]
		}
	];

	// The `show` flag is internal to filtering and not part of AdminNavItem.
	return all
		.map((g) => ({
			...g,
			items: g.items.filter((i) => i.show).map(({ href, label, icon }) => ({ href, label, icon }))
		}))
		.filter((g) => g.items.length > 0);
}

/** The nav href whose link owns the current path, or '' when none does. */
export function activeAdminHref(pathname: string, locale: Locale): string {
	const path = pathname.replace(/\/+$/, '');
	for (const g of adminNavGroups()) {
		for (const it of g.items) {
			const base = localize(it.href, locale).replace(/\/+$/, '');
			if (path === base || path.startsWith(base + '/')) return it.href;
		}
	}
	return '';
}

/** Breadcrumb labels for the active nav item. */
export function adminBreadcrumb(
	pathname: string,
	locale: Locale
): { group: string; item: string; leaf: string } | null {
	const active = activeAdminHref(pathname, locale);
	if (!active) return null;
	for (const g of adminNavGroups()) {
		const item = g.items.find((i) => i.href === active);
		if (!item) continue;
		const leaf = pathname.endsWith('/new')
			? t().admin.newItem
			: pathname.endsWith('/edit')
				? t().admin.editItem
				: '';
		return { group: g.title(), item: item.label(), leaf };
	}
	return null;
}
