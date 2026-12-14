import type { Context } from 'hono';
import { and, desc, eq, like, sql } from 'drizzle-orm';
import { createDb } from '../../db';
import { permissions, rolePermissions, roles, userRoles } from '../../db/schema';
import type { Env } from '../../http/middleware';
import { created, fail, ok, paginated, withMessage } from '../../http/response';
import type { StoreRole, UpdateRole } from '../../requests/role';
import { resolvePermissionIds } from '../../services/rbac';

export async function index(c: Context<Env>) {
	const { page, limit, sort, slug, name, permissions: permissionsParam } = c.req.valid('query' as never) as {
		page: number;
		limit: number;
		sort:
			| 'slug_asc'
			| 'slug_desc'
			| 'name_asc'
			| 'name_desc'
			| 'users_asc'
			| 'users_desc'
			| 'permissions_asc'
			| 'permissions_desc';
		slug?: string;
		name?: string;
		permissions?: string;
	};
	const db = createDb(c.env.DB);
	const where = [];
	if (slug) where.push(like(roles.slug, `%${slug}%`));
	if (name) where.push(like(roles.name, `%${name}%`));
	if (permissionsParam) {
		const permissionSlugs = permissionsParam.split(',').map((value) => value.trim()).filter(Boolean);
		if (permissionSlugs.length) {
			const permissionList = sql.join(permissionSlugs.map((value) => sql`${value}`), sql`, `);
			where.push(
				sql`${roles.id} IN (SELECT ${rolePermissions.roleId} FROM ${rolePermissions} INNER JOIN ${permissions} ON ${permissions.id} = ${rolePermissions.permissionId} WHERE ${permissions.slug} IN (${permissionList}))`
			);
		}
	}
	const clause = where.length ? and(...where) : undefined;
	const total = (await db.select({ count: sql<number>`count(*)` }).from(roles).where(clause).get())?.count ?? 0;
	const usersCount = sql`(SELECT count(*) FROM ${userRoles} WHERE ${userRoles.roleId} = ${roles.id})`;
	const permsCount = sql`(SELECT count(*) FROM ${rolePermissions} WHERE ${rolePermissions.roleId} = ${roles.id})`;
	const orderBy =
		sort === 'slug_desc'
			? desc(roles.slug)
			: sort === 'name_asc'
				? roles.name
				: sort === 'name_desc'
					? desc(roles.name)
					: sort === 'users_asc'
						? usersCount
						: sort === 'users_desc'
							? desc(usersCount)
							: sort === 'permissions_asc'
								? permsCount
								: sort === 'permissions_desc'
									? desc(permsCount)
									: roles.slug;
	const rows = await db
		.select()
		.from(roles)
		.where(clause)
		.orderBy(orderBy)
		.limit(limit)
		.offset((page - 1) * limit)
		.all();
	const items = await Promise.all(
		rows.map(async (r) => {
			const perms = await db
				.select({ slug: permissions.slug })
				.from(rolePermissions)
				.innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
				.where(eq(rolePermissions.roleId, r.id))
				.orderBy(permissions.slug)
				.all();
			const usersCount = await db
				.select({ count: sql<number>`count(*)` })
				.from(userRoles)
				.where(eq(userRoles.roleId, r.id))
				.get();
			return { ...r, permissions: perms.map((p) => p.slug), users: usersCount?.count ?? 0 };
		})
	);
	return paginated(c, items, page, limit, total);
}

export async function store(c: Context<Env>) {
	const { slug, name, permissions: permSlugs } = c.req.valid('json' as never) as StoreRole;
	const db = createDb(c.env.DB);
	if (await db.select({ id: roles.id }).from(roles).where(eq(roles.slug, slug)).get()) {
		return fail(c, 409, 'role already exists');
	}
	const permRows = await resolvePermissionIds(db, permSlugs);
	if ('missing' in permRows) return fail(c, 400, `unknown permissions: ${permRows.missing.join(', ')}`);
	const [role] = await db.insert(roles).values({ slug, name }).returning();
	for (const p of permRows) await db.insert(rolePermissions).values({ roleId: role.id, permissionId: p.id });
	return created(c, { ...role, permissions: permSlugs }, 'Role created');
}

export async function update(c: Context<Env>) {
	const slug = (c.req.param('slug') as string);
	const patch = c.req.valid('json' as never) as UpdateRole;
	const db = createDb(c.env.DB);
	const role = await db.select().from(roles).where(eq(roles.slug, slug)).get();
	if (!role) return fail(c, 404, 'not found');
	if (patch.name !== undefined) await db.update(roles).set({ name: patch.name }).where(eq(roles.id, role.id));
	if (patch.permissions !== undefined) {
		const permRows = await resolvePermissionIds(db, patch.permissions);
		if ('missing' in permRows) return fail(c, 400, `unknown permissions: ${permRows.missing.join(', ')}`);
		await db.delete(rolePermissions).where(eq(rolePermissions.roleId, role.id));
		for (const p of permRows) await db.insert(rolePermissions).values({ roleId: role.id, permissionId: p.id });
	}
	const perms = await db
		.select({ slug: permissions.slug })
		.from(rolePermissions)
		.innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
		.where(eq(rolePermissions.roleId, role.id))
		.orderBy(permissions.slug)
		.all();
	const updated = await db.select().from(roles).where(eq(roles.id, role.id)).get();
	return ok(c, { ...updated, permissions: perms.map((p) => p.slug) }, 'Role updated');
}

export async function destroy(c: Context<Env>) {
	const slug = (c.req.param('slug') as string);
	const db = createDb(c.env.DB);
	const role = await db.select().from(roles).where(eq(roles.slug, slug)).get();
	if (!role) return fail(c, 404, 'not found');
	const assigned = await db
		.select({ count: sql<number>`count(*)` })
		.from(userRoles)
		.where(eq(userRoles.roleId, role.id))
		.get();
	if ((assigned?.count ?? 0) > 0) return fail(c, 409, 'role is assigned to users');
	await db.delete(rolePermissions).where(eq(rolePermissions.roleId, role.id));
	await db.delete(roles).where(eq(roles.id, role.id));
	return withMessage(c, 'Role deleted');
}
