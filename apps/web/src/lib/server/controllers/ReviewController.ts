import type { Context } from 'hono';
import { and, desc, eq, sql } from 'drizzle-orm';
import { createDb } from '../db';
import { products, reviews } from '../db/schema';
import type { Env } from '../http/middleware';
import { fail } from '../http/response';

type PublicReviewsQuery = { page: number; limit: number; rating?: number };

/** Public: approved reviews for one product, plus a global rating summary.
 *  `total` is the filtered result count; `reviewCount`, `average`, and
 *  `distribution` always describe all approved reviews for the product.
 *  Envelope: { data, meta: { page, limit, total, average, reviewCount, distribution } }. */
export async function listForProduct(c: Context<Env>) {
	const slug = c.req.param('slug') as string;
	const { page, limit, rating } = c.req.valid('query' as never) as PublicReviewsQuery;
	const db = createDb(c.env.DB);

	const product = await db.select({ id: products.id }).from(products).where(eq(products.slug, slug)).get();
	if (!product) return fail(c, 404, 'not found');

	const base = and(eq(reviews.productId, product.id), eq(reviews.status, 'approved'));
	const listWhere = rating ? and(base, eq(reviews.rating, rating)) : base;

	const rows = await db
		.select({
			id: reviews.id,
			authorName: reviews.authorName,
			rating: reviews.rating,
			body: reviews.body,
			locale: reviews.locale,
			source: reviews.source,
			sourceUrl: reviews.sourceUrl,
			reviewedAt: reviews.reviewedAt,
			createdAt: reviews.createdAt
		})
		.from(reviews)
		.where(listWhere)
		.orderBy(desc(sql`coalesce(${reviews.reviewedAt}, ${reviews.createdAt})`), desc(reviews.id))
		.limit(limit)
		.offset((page - 1) * limit)
		.all();

	const total = (await db.select({ count: sql<number>`count(*)` }).from(reviews).where(listWhere).get())?.count ?? 0;

	const agg = await db
		.select({
			total: sql<number>`count(*)`,
			average: sql<number>`coalesce(avg(${reviews.rating}), 0)`,
			r1: sql<number>`coalesce(sum(case when ${reviews.rating} = 1 then 1 else 0 end), 0)`,
			r2: sql<number>`coalesce(sum(case when ${reviews.rating} = 2 then 1 else 0 end), 0)`,
			r3: sql<number>`coalesce(sum(case when ${reviews.rating} = 3 then 1 else 0 end), 0)`,
			r4: sql<number>`coalesce(sum(case when ${reviews.rating} = 4 then 1 else 0 end), 0)`,
			r5: sql<number>`coalesce(sum(case when ${reviews.rating} = 5 then 1 else 0 end), 0)`
		})
		.from(reviews)
		.where(base)
		.get();

	return c.json({
		data: rows,
		meta: {
			page,
			limit,
			total,
			average: Number((agg?.average ?? 0).toFixed(2)),
			reviewCount: agg?.total ?? 0,
			distribution: {
				1: agg?.r1 ?? 0,
				2: agg?.r2 ?? 0,
				3: agg?.r3 ?? 0,
				4: agg?.r4 ?? 0,
				5: agg?.r5 ?? 0
			}
		}
	});
}
