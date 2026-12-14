import { z } from 'zod';
import { paginationQuerySchema } from './common';

export const reviewStatusSchema = z.enum(['draft', 'approved']);
export const reviewSourceSchema = z.enum(['manual', 'shopee', 'tokopedia']);

const isRealDate = (value: string) => {
	const [y, m, d] = value.split('-').map(Number);
	const date = new Date(Date.UTC(y, m - 1, d));
	return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

const dateOnlyValue = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'use YYYY-MM-DD')
	.refine(isRealDate, 'invalid calendar date');

/** Normalize `YYYY-MM-DD`, `YYYY-MM-DD HH:MM`, or `YYYY-MM-DDTHH:MM`. */
const normalizeDateTime = (value: unknown) => {
	if (typeof value !== 'string') return value;
	const raw = value.trim().replace('T', ' ');
	const match = raw.match(/^(\d{4}-\d{2}-\d{2})(?:\s+(\d{1,2}):(\d{2}))?$/);
	if (!match) return raw;
	if (!match[2]) return match[1];
	return `${match[1]} ${match[2].padStart(2, '0')}:${match[3]}`;
};

const isRealDateTime = (value: string) => {
	const [datePart, timePart] = value.split(' ');
	if (!isRealDate(datePart)) return false;
	if (!timePart) return true;
	const [hours, minutes] = timePart.split(':').map(Number);
	return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59;
};

const dateTimeValue = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/, 'use YYYY-MM-DD or YYYY-MM-DD HH:MM')
	.refine(isRealDateTime, 'invalid date/time');

const dateRule = z.preprocess(
	(value) => (value === '' ? undefined : normalizeDateTime(value)),
	dateTimeValue.optional().nullable()
);
const dateQueryRule = z.preprocess((value) => (value === '' ? undefined : value), dateOnlyValue.optional());

/** Empty query-string values mean "unset" (hand-edited or shared URLs). */
const emptyToUndefined = (value: unknown) => (value === '' ? undefined : value);

const httpUrl = (value: string) => {
	try {
		const u = new URL(value);
		return u.protocol === 'http:' || u.protocol === 'https:';
	} catch {
		return false;
	}
};

const urlRule = z
	.string()
	.trim()
	.url('must be a valid URL')
	.max(500)
	.refine(httpUrl, 'must be an http(s) URL')
	.optional()
	.nullable();

export const storeReviewSchema = z.object({
	productId: z.number().int().positive(),
	authorName: z.string().trim().min(2).max(80),
	rating: z.number().int().min(1).max(5),
	body: z.string().trim().min(1).max(2000),
	locale: z.enum(['id', 'en']).default('id'),
	source: reviewSourceSchema.default('manual'),
	sourceUrl: urlRule,
	reviewedAt: dateRule,
	status: reviewStatusSchema.default('draft')
});
export type StoreReview = z.infer<typeof storeReviewSchema>;

export const updateReviewSchema = z.object({
	authorName: z.string().trim().min(2).max(80).optional(),
	rating: z.number().int().min(1).max(5).optional(),
	body: z.string().trim().min(1).max(2000).optional(),
	locale: z.enum(['id', 'en']).optional(),
	source: reviewSourceSchema.optional(),
	sourceUrl: urlRule,
	reviewedAt: dateRule,
	status: reviewStatusSchema.optional()
});
export type UpdateReview = z.infer<typeof updateReviewSchema>;

export const bulkReviewSchema = z
	.object({
		create: z.array(storeReviewSchema).max(200).default([]),
		update: z.array(z.object({ id: z.number().int().positive(), patch: updateReviewSchema })).max(200).default([]),
		delete: z.array(z.number().int().positive()).max(200).default([])
	})
	.refine((value) => value.create.length + value.update.length + value.delete.length > 0, {
		message: 'no changes'
	});
export type BulkReview = z.infer<typeof bulkReviewSchema>;

export const reviewSortSchema = z.preprocess(
	emptyToUndefined,
	z
		.enum([
			'created_asc',
			'created_desc',
			'product_asc',
			'product_desc',
			'rating_asc',
			'rating_desc',
			'source_asc',
			'source_desc',
			'reviewed_asc',
			'reviewed_desc',
			'status_asc',
			'status_desc'
		])
		.default('reviewed_desc')
);

/** Query-string list: accepts "a,b" (comma separated). Empty -> undefined. */
function csvList<T extends z.ZodTypeAny>(item: T) {
	return z.preprocess((value) => {
		if (value === undefined || value === null || value === '') return undefined;
		if (Array.isArray(value)) return value;
		return String(value)
			.split(',')
			.map((v) => v.trim())
			.filter(Boolean);
	}, z.array(item).optional());
}

export const publicReviewsQuerySchema = paginationQuerySchema.extend({
	limit: z.coerce.number().int().min(1).max(50).default(10),
	rating: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(5).optional())
});

export const reviewsQuerySchema = paginationQuerySchema.extend({
	status: z.preprocess(emptyToUndefined, z.enum(['all', 'draft', 'approved']).default('all')),
	sources: csvList(reviewSourceSchema),
	ratings: csvList(z.coerce.number().int().min(1).max(5)),
	productId: csvList(z.coerce.number().int().positive()),
	author: z.string().trim().optional(),
	body: z.string().trim().optional(),
	from: dateQueryRule,
	to: dateQueryRule,
	sort: reviewSortSchema,
	limit: z.coerce.number().int().min(1).max(200).default(10)
});
export type ReviewsQuery = z.infer<typeof reviewsQuerySchema>;
