import type { Context } from 'hono';
import { and, desc, eq, gte, inArray, isNotNull, isNull, like, lte, sql } from 'drizzle-orm';
import { createDb } from '../../db';
import { leads } from '../../db/schema';
import type { Env } from '../../http/middleware';
import { fail, ok } from '../../http/response';

type LeadSort =
	| 'created_asc'
	| 'created_desc'
	| 'name_asc'
	| 'name_desc'
	| 'email_asc'
	| 'email_desc'
	| 'status_asc'
	| 'status_desc';

type LeadView = 'active' | 'archived' | 'trash';

/** Admin list contact inquiries (RBAC: leads.read). */
export async function index(c: Context<Env>) {
	const { sort, view, page, limit, name, email, company, message, statuses, from, to } = c.req.valid(
		'query' as never
	) as {
		sort: LeadSort;
		view: LeadView;
		page: number;
		limit: number;
		name?: string;
		email?: string;
		company?: string;
		message?: string;
		statuses?: string;
		from?: string;
		to?: string;
	};
	const db = createDb(c.env.DB);
	const baseWhere = [];
	if (name) baseWhere.push(like(leads.name, `%${name}%`));
	if (email) baseWhere.push(like(leads.email, `%${email}%`));
	if (company) baseWhere.push(like(leads.company, `%${company}%`));
	if (message) baseWhere.push(like(leads.message, `%${message}%`));
	if (statuses) {
		const list = [...new Set(statuses.split(',').map((v) => v.trim()).filter(Boolean))];
		if (list.length) baseWhere.push(inArray(leads.status, list));
	}
	if (from) baseWhere.push(gte(leads.createdAt, `${from} 00:00:00`));
	if (to) baseWhere.push(lte(leads.createdAt, `${to} 23:59:59`));
	const baseClause = baseWhere.length ? and(...baseWhere) : undefined;

	// Counts for the Active / Archived / Trash tabs, respecting the active filters.
	const countsRow = await db
		.select({
			active: sql<number>`sum(case when ${leads.archivedAt} is null and ${leads.deletedAt} is null then 1 else 0 end)`,
			archived: sql<number>`sum(case when ${leads.archivedAt} is not null and ${leads.deletedAt} is null then 1 else 0 end)`,
			trash: sql<number>`sum(case when ${leads.deletedAt} is not null then 1 else 0 end)`
		})
		.from(leads)
		.where(baseClause)
		.get();
	const counts = {
		active: countsRow?.active ?? 0,
		archived: countsRow?.archived ?? 0,
		trash: countsRow?.trash ?? 0
	};

	const viewWhere = [];
	if (view === 'trash') {
		viewWhere.push(isNotNull(leads.deletedAt));
	} else if (view === 'archived') {
		viewWhere.push(isNotNull(leads.archivedAt), isNull(leads.deletedAt));
	} else {
		viewWhere.push(isNull(leads.archivedAt), isNull(leads.deletedAt));
	}
	const where = [...baseWhere, ...viewWhere];
	const clause = and(...where);
	const total = (await db.select({ count: sql<number>`count(*)` }).from(leads).where(clause).get())?.count ?? 0;

	// Keep the pipeline order (new → read → contacted → won → lost) when sorting by status.
	const statusRank = sql`case ${leads.status} when 'new' then 0 when 'read' then 1 when 'contacted' then 2 when 'won' then 3 when 'lost' then 4 else 5 end`;
	const orderBy =
		sort === 'created_asc'
			? leads.createdAt
			: sort === 'name_asc'
				? leads.name
				: sort === 'name_desc'
					? desc(leads.name)
					: sort === 'email_asc'
						? leads.email
						: sort === 'email_desc'
							? desc(leads.email)
							: sort === 'status_asc'
								? statusRank
								: sort === 'status_desc'
									? desc(statusRank)
									: desc(leads.createdAt);
	const items = await db
		.select({
			id: leads.id,
			name: leads.name,
			email: leads.email,
			company: leads.company,
			volume: leads.volume,
			message: leads.message,
			status: leads.status,
			archivedAt: leads.archivedAt,
			deletedAt: leads.deletedAt,
			createdAt: leads.createdAt
		})
		.from(leads)
		.where(clause)
		.orderBy(orderBy)
		.limit(limit)
		.offset((page - 1) * limit)
		.all();
	return c.json({ data: items, meta: { page, limit, total, counts } });
}

/** Admin lead detail (RBAC: leads.read). */
export async function show(c: Context<Env>) {
	const id = Number(c.req.param('id') as string);
	if (!Number.isInteger(id)) return fail(c, 400, 'invalid id');
	const db = createDb(c.env.DB);
	const row = await db.select().from(leads).where(eq(leads.id, id)).get();
	if (!row) return fail(c, 404, 'not found');
	return ok(c, row);
}

/** Admin lead status update (RBAC: leads.write). */
export async function update(c: Context<Env>) {
	const id = Number(c.req.param('id') as string);
	if (!Number.isInteger(id)) return fail(c, 400, 'invalid id');
	const { status } = c.req.valid('json' as never) as { status: string };
	const db = createDb(c.env.DB);
	const existing = await db.select({ id: leads.id }).from(leads).where(eq(leads.id, id)).get();
	if (!existing) return fail(c, 404, 'not found');
	await db.update(leads).set({ status }).where(eq(leads.id, id));
	const row = await db.select().from(leads).where(eq(leads.id, id)).get();
	return ok(c, row);
}

/** Bulk status / archive / trash / restore (RBAC: leads.write). */
export async function bulk(c: Context<Env>) {
	const { ids, status, action } = c.req.valid('json' as never) as {
		ids: number[];
		status?: string;
		action?: 'archive' | 'unarchive' | 'trash' | 'restore';
	};
	const db = createDb(c.env.DB);
	const target = inArray(leads.id, ids);
	if (status) {
		await db.update(leads).set({ status }).where(target);
	} else if (action === 'archive') {
		await db.update(leads).set({ archivedAt: sql`(datetime('now'))`, deletedAt: null }).where(target);
	} else if (action === 'unarchive') {
		await db.update(leads).set({ archivedAt: null }).where(target);
	} else if (action === 'trash') {
		await db.update(leads).set({ deletedAt: sql`(datetime('now'))` }).where(target);
	} else if (action === 'restore') {
		await db.update(leads).set({ deletedAt: null }).where(target);
	}
	return ok(c, { updated: ids.length, status: status ?? null, action: action ?? null });
}

/** Permanently delete leads that are in Trash (RBAC: leads.delete). */
export async function bulkDelete(c: Context<Env>) {
	const { ids } = c.req.valid('json' as never) as { ids: number[] };
	const db = createDb(c.env.DB);
	await db.delete(leads).where(and(inArray(leads.id, ids), isNotNull(leads.deletedAt)));
	return ok(c, { deleted: ids.length });
}
