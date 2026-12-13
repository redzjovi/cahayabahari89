<script lang="ts">
	import { t } from '$lib/locale.svelte';
	import { localize } from '$lib/routes';
	import { adminSession } from '$lib/admin-session.svelte';
	import ReqMark from '$lib/components/ReqMark.svelte';
	import FishMark from '$lib/components/FishMark.svelte';
	import * as Card from '$lib/components/ui/card/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	let { data } = $props();
	let email = $state('');
	let password = $state('');
	let showPassword = $state(false);
	let error = $state('');
	let busy = $state(false);

	onMount(async () => {
		adminSession.init();
		if (adminSession.user || (await adminSession.refresh())) await goto(localize('/admin/users', data.locale));
	});

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		busy = true;
		try {
			const res = await fetch('/api/auth/login', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ email, password })
			});
			if (!res.ok) {
				error = t().admin.badCredentials;
				return;
			}
			const body = (await res.json()) as { data: { token: string } };
			adminSession.setToken(body.data.token);
			// Invalidate cached auth/me so layout's next refresh fetches fresh user (5m cache would otherwise serve stale empty)
			try { const { queryClient } = await import('$lib/queryClient'); const { qk } = await import('$lib/queries/keys'); queryClient.invalidateQueries({ queryKey: qk.authMe() }); } catch {}
			await goto(localize('/admin/users', data.locale));
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>{t().admin.loginTitle} — Cahaya Bahari 89</title></svelte:head>

<div class="flex min-h-[calc(100svh-3.5rem)] items-center justify-center bg-admin p-6">
	<div class="w-full max-w-sm">
		<Card.Root>
			<Card.Header class="items-center text-center">
				<div class="mb-1 flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
					<FishMark cls="size-6" />
				</div>
				<Card.Title class="text-xl">{t().admin.loginTitle}</Card.Title>
				<Card.Description>{t().admin.loginSub}</Card.Description>
			</Card.Header>
			<Card.Content>
				{#if error}
					<div class="mb-4 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
				{/if}
				<form onsubmit={submit} class="grid gap-4">
					<div class="grid gap-2">
						<Label for="admin-email">{t().admin.email} <ReqMark /></Label>
						<Input
							id="admin-email"
							type="email"
							bind:value={email}
							required
							autocomplete="username"
							class="h-10"
						/>
					</div>
					<div class="grid gap-2">
						<Label for="admin-password">{t().admin.password} <ReqMark /></Label>
						<div class="relative">
							<Input
								id="admin-password"
								type={showPassword ? 'text' : 'password'}
								bind:value={password}
								required
								autocomplete="current-password"
								class="h-10 pr-11"
							/>
							<button
								type="button"
								onclick={() => (showPassword = !showPassword)}
								aria-pressed={showPassword}
								aria-label={showPassword ? t().admin.hidePassword : t().admin.showPassword}
								title={showPassword ? t().admin.hidePassword : t().admin.showPassword}
								class="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground transition hover:text-foreground"
							>
								{#if showPassword}
									<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="2" y1="2" x2="22" y2="22"/></svg>
								{:else}
									<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="size-4" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
								{/if}
							</button>
						</div>
					</div>
					<Button type="submit" class="h-10 w-full" disabled={busy}>
						{busy ? '…' : t().admin.signIn}
					</Button>
				</form>
			</Card.Content>
		</Card.Root>
		<a href={localize('/', data.locale)} class="mt-4 block text-center text-sm text-muted-foreground transition hover:text-foreground">
			{t().admin.backToSite}
		</a>
	</div>
</div>
