import type { Context } from 'hono';
import { and, desc, eq, inArray, like, sql } from 'drizzle-orm';
import { createDb } from '../../db';
import { products, reviews } from '../../db/schema';
import type { Env } from '../../http/middleware';
import { created, fail, ok, paginated, withMessage } from '../../http/response';
import type { ReviewsQuery, StoreReview, UpdateReview, BulkReview } from '../../requests/review';

/** Admin list reviews (RBAC: reviews.read). */
export async function index(c: Context<Env>) {
	const { status, sources, ratings, productId, author, body, from, to, sort, page, limit } = c.req.valid(
		'query' as never
	) as ReviewsQuery;
	if (from && to && from > to) return fail(c, 400, 'from must not exceed to');
	const db = createDb(c.env.DB);

	const where = [];
	if (status !== 'all') where.push(eq(reviews.status, status));
	if (sources?.length) where.push(inArray(reviews.source, sources));
	if (ratings?.length) where.push(inArray(reviews.rating, ratings));
	if (productId?.length) where.push(inArray(reviews.productId, productId));
	if (author) where.push(like(reviews.authorName, `%${author}%`));
	if (body) where.push(like(reviews.body, `%${body}%`));
	// Date filter follows the day shown in the table, even when reviewedAt has a time.
	const reviewMoment = sql`coalesce(${reviews.reviewedAt}, ${reviews.createdAt})`;
	const day = sql`substr(${reviewMoment}, 1, 10)`;
	if (from) where.push(sql`${day} >= ${from}`);
	if (to) where.push(sql`${day} <= ${to}`);
	const clause = where.length ? and(...where) : undefined;

	const total = (await db.select({ count: sql<number>`count(*)` }).from(reviews).where(clause).get())?.count ?? 0;

	const orderBy =
		sort === 'created_asc'
			? reviews.createdAt
			: sort === 'product_asc'
				? products.name
				: sort === 'product_desc'
					? desc(products.name)
					: sort === 'rating_asc'
						? reviews.rating
						: sort === 'rating_desc'
							? desc(reviews.rating)
							: sort === 'source_asc'
								? reviews.source
								: sort === 'source_desc'
									? desc(reviews.source)
									: sort === 'status_asc'
										? reviews.status
										: sort === 'status_desc'
											? desc(reviews.status)
											: sort === 'reviewed_asc'
												? reviewMoment
												: sort === 'reviewed_desc'
													? desc(reviewMoment)
													: desc(reviews.createdAt);

	const items = await db
		.select({
			id: reviews.id,
			productId: reviews.productId,
			productName: products.name,
			productSlug: products.slug,
			authorName: reviews.authorName,
			rating: reviews.rating,
			body: reviews.body,
			locale: reviews.locale,
			source: reviews.source,
			sourceUrl: reviews.sourceUrl,
			reviewedAt: reviews.reviewedAt,
			status: reviews.status,
			createdAt: reviews.createdAt,
			updatedAt: reviews.updatedAt
		})
		.from(reviews)
		.innerJoin(products, eq(reviews.productId, products.id))
		.where(clause)
		.orderBy(orderBy, desc(reviews.id))
		.limit(limit)
		.offset((page - 1) * limit)
		.all();

	return paginated(c, items, page, limit, total);
}

/** Admin show one review (RBAC: reviews.read). */
export async function show(c: Context<Env>) {
	const id = Number(c.req.param('id'));
	if (!Number.isInteger(id)) return fail(c, 400, 'invalid id');
	const db = createDb(c.env.DB);
	const row = await db
		.select({
			id: reviews.id,
			productId: reviews.productId,
			productName: products.name,
			productSlug: products.slug,
			authorName: reviews.authorName,
			rating: reviews.rating,
			body: reviews.body,
			locale: reviews.locale,
			source: reviews.source,
			sourceUrl: reviews.sourceUrl,
			reviewedAt: reviews.reviewedAt,
			status: reviews.status,
			createdAt: reviews.createdAt,
			updatedAt: reviews.updatedAt
		})
		.from(reviews)
		.innerJoin(products, eq(reviews.productId, products.id))
		.where(eq(reviews.id, id))
		.get();
	if (!row) return fail(c, 404, 'not found');
	return ok(c, row);
}

/** Admin create review (RBAC: reviews.write). */
export async function store(c: Context<Env>) {
	const data = c.req.valid('json' as never) as StoreReview;
	const db = createDb(c.env.DB);

	const product = await db.select({ id: products.id }).from(products).where(eq(products.id, data.productId)).get();
	if (!product) return fail(c, 400, 'unknown productId');

	const duplicate = await db
		.select({ id: reviews.id })
		.from(reviews)
		.where(and(eq(reviews.productId, data.productId), eq(reviews.authorName, data.authorName), eq(reviews.body, data.body)))
		.get();
	if (duplicate) return fail(c, 409, 'review already exists');

	const [row] = await db
		.insert(reviews)
		.values({
			productId: data.productId,
			authorName: data.authorName,
			rating: data.rating,
			body: data.body,
			locale: data.locale,
			source: data.source,
			sourceUrl: data.sourceUrl ?? null,
			reviewedAt: data.reviewedAt ?? null,
			status: data.status
		})
		.returning();
	return created(c, row, 'Review created');
}

/** Admin update review (RBAC: reviews.write). */
export async function update(c: Context<Env>) {
	const id = Number(c.req.param('id'));
	if (!Number.isInteger(id)) return fail(c, 400, 'invalid id');
	const patch = c.req.valid('json' as never) as UpdateReview;
	const db = createDb(c.env.DB);

	const existing = await db.select().from(reviews).where(eq(reviews.id, id)).get();
	if (!existing) return fail(c, 404, 'not found');

	const merged = { ...existing, ...patch };
	const sourceUrl = merged.source === 'manual' ? null : (merged.sourceUrl ?? null);

	const [updated] = await db
		.update(reviews)
		.set({
			...patch,
			sourceUrl,
			reviewedAt: merged.reviewedAt ?? null,
			updatedAt: sql`(datetime('now'))`
		})
		.where(eq(reviews.id, id))
		.returning();
	return ok(c, updated, 'Review updated');
}

/** Admin delete review (RBAC: reviews.write). */
export async function destroy(c: Context<Env>) {
	const id = Number(c.req.param('id'));
	if (!Number.isInteger(id)) return fail(c, 400, 'invalid id');
	const db = createDb(c.env.DB);
	const existing = await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.id, id)).get();
	if (!existing) return fail(c, 404, 'not found');
	await db.delete(reviews).where(eq(reviews.id, id));
	return withMessage(c, 'Review deleted');
}

/** Admin bulk save: create + update + delete in one D1 batch (RBAC: reviews.write). */
export async function bulkSave(c: Context<Env>) {
	const { create, update, delete: remove } = c.req.valid('json' as never) as BulkReview;
	const db = createDb(c.env.DB);

	const productIds = [...new Set(create.map((r) => r.productId))];
	if (productIds.length) {
		const found = await db.select({ id: products.id }).from(products).where(inArray(products.id, productIds)).all();
		const known = new Set(found.map((p) => p.id));
		const missing = productIds.filter((id) => !known.has(id));
		if (missing.length) {
			return fail(c, 422, 'validation failed', { errors: { productId: [`unknown product: ${missing.join(', ')}`] } });
		}
	}

	const ids = [...new Set([...update.map((u) => u.id), ...remove])];
	if (ids.length) {
		const found = await db.select({ id: reviews.id }).from(reviews).where(inArray(reviews.id, ids)).all();
		const known = new Set(found.map((r) => r.id));
		const missing = ids.filter((id) => !known.has(id));
		if (missing.length) {
			return fail(c, 422, 'validation failed', { errors: { id: [`unknown review: ${missing.join(', ')}`] } });
		}
	}

	const statements = [
		...create.map((r) =>
			db.insert(reviews).values({
				productId: r.productId,
				authorName: r.authorName,
				rating: r.rating,
				body: r.body,
				locale: r.locale,
				source: r.source,
				sourceUrl: r.source === 'manual' ? null : (r.sourceUrl ?? null),
				reviewedAt: r.reviewedAt ?? null,
				status: r.status
			})
		),
		...update.map((u) =>
			db
				.update(reviews)
				.set({
					...u.patch,
					...(u.patch.source === 'manual' ? { sourceUrl: null } : {}),
					updatedAt: sql`(datetime('now'))`
				})
				.where(eq(reviews.id, u.id))
		),
		...remove.map((id) => db.delete(reviews).where(eq(reviews.id, id)))
	];

	await db.batch(statements as never);
	return ok(c, { created: create.length, updated: update.length, deleted: remove.length }, 'Reviews saved');
}
