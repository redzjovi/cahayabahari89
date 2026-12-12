import type { Context } from 'hono';
import { and, desc, eq, inArray, like, sql } from 'drizzle-orm';
import { createDb } from '../../db';
import { products, reviews } from '../../db/schema';
import type { Env } from '../../http/middleware';
import { created, fail, ok, paginated, withMessage } from '../../http/response';
import type { ReviewsQuery, StoreReview, UpdateReview } from '../../requests/review';

/** Admin list reviews (RBAC: reviews.read). */
export async function index(c: Context<Env>) {
	const { status, source, rating, productId, author, body, from, to, sort, page, limit } = c.req.valid(
		'query' as never
	) as ReviewsQuery;
	if (from && to && from > to) return fail(c, 400, 'from must not exceed to');
	const db = createDb(c.env.DB);

	const where = [];
	if (status !== 'all') where.push(eq(reviews.status, status));
	if (source?.length) where.push(inArray(reviews.source, source));
	if (rating?.length) where.push(inArray(reviews.rating, rating));
	if (productId) where.push(eq(reviews.productId, productId));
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
