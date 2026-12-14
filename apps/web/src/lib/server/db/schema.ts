import { sqliteTable, text, integer, index, primaryKey } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const categories = sqliteTable(
	'categories',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		slug: text('slug').notNull().unique(),
		name: text('name').notNull(), // ID label (display); EN falls back to this
		status: text('status').notNull().default('active'), // active | draft
		// Self-referencing FK enforced at app level (avoids TS circular-inference error).
		parentId: integer('parent_id'),
		createdAt: text('created_at').default(sql`(datetime('now'))`)
	},
	(table) => [index('categories_slug_idx').on(table.slug)]
);

export const products = sqliteTable(
	'products',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		slug: text('slug').notNull().unique(),
		sku: text('sku').unique(),
		name: text('name').notNull(),
		description: text('description'),
		price: integer('price').notNull().default(0), // store IDR rupiah directly
		categoryId: integer('category_id').references(() => categories.id),
		status: text('status').notNull().default('active'), // active | draft
		createdAt: text('created_at').default(sql`(datetime('now'))`),
		updatedAt: text('updated_at').default(sql`(datetime('now'))`)
	},
	(table) => [
		index('products_slug_idx').on(table.slug),
		index('products_category_idx').on(table.categoryId),
		index('products_status_idx').on(table.status),
		index('products_updated_idx').on(table.updatedAt)
	]
);

export const productImages = sqliteTable(
	'product_images',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		productId: integer('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade' }),
		r2Key: text('r2_key').notNull(),
		alt: text('alt'),
		sort: integer('sort').notNull().default(0)
	},
	(table) => [index('product_images_product_idx').on(table.productId)]
);

export const productSlugRedirects = sqliteTable(
	'product_slug_redirects',
	{
		oldSlug: text('old_slug').primaryKey(),
		productId: integer('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade' })
	},
	(table) => [index('product_slug_redirects_product_idx').on(table.productId)]
);

/** Product reviews. Admin-curated in phase 1 (source = marketplace or manual). */
export const reviews = sqliteTable(
	'reviews',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		productId: integer('product_id')
			.notNull()
			.references(() => products.id, { onDelete: 'cascade' }),
		authorName: text('author_name').notNull(),
		rating: integer('rating').notNull(), // 1..5
		body: text('body').notNull(),
		locale: text('locale').notNull().default('id'), // id | en
		source: text('source').notNull().default('manual'), // manual | shopee | tokopedia
		sourceUrl: text('source_url'),
		reviewedAt: text('reviewed_at'), // YYYY-MM-DD (original review date)
		status: text('status').notNull().default('draft'), // draft | approved
		createdAt: text('created_at').default(sql`(datetime('now'))`),
		updatedAt: text('updated_at').default(sql`(datetime('now'))`)
	},
	(table) => [
		index('reviews_product_status_idx').on(table.productId, table.status),
		index('reviews_status_idx').on(table.status)
	]
);

/** Curated home picks (ordered). Product delete cascades the pick away. */
export const featuredProducts = sqliteTable('featured_products', {
	productId: integer('product_id')
		.primaryKey()
		.references(() => products.id, { onDelete: 'cascade' }),
	sort: integer('sort').notNull().default(0)
});

export const leads = sqliteTable(
	'leads',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		name: text('name').notNull(),
		email: text('email').notNull(),
		company: text('company'),
		volume: text('volume'),
		message: text('message').notNull(),
		status: text('status').notNull().default('new'), // new | read | contacted | won | lost
		archivedAt: text('archived_at'),
		deletedAt: text('deleted_at'),
		createdAt: text('created_at').default(sql`(datetime('now'))`)
	},
	(table) => [
		index('leads_status_idx').on(table.status),
		index('leads_archived_idx').on(table.archivedAt),
		index('leads_deleted_idx').on(table.deletedAt)
	]
);

// ── CMS: menus + page content (ID is source of truth, EN falls back to ID) ──

export const menus = sqliteTable(
	'menus',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		location: text('location').notNull().default('header'), // header | social
		labelEn: text('label_en').notNull().default(''),
		labelId: text('label_id').notNull().default(''),
		href: text('href').notNull().default('/'),
		sort: integer('sort').notNull().default(0),
		visible: integer('visible').notNull().default(1), // 1 | 0
		createdAt: text('created_at').default(sql`(datetime('now'))`),
		updatedAt: text('updated_at').default(sql`(datetime('now'))`)
	},
	(table) => [
		index('menus_location_idx').on(table.location),
		index('menus_sort_idx').on(table.sort)
	]
);

export const pageSections = sqliteTable(
	'page_sections',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		page: text('page').notNull(), // home | about | contact | site
		locale: text('locale').notNull().default('id'), // id | en
		key: text('key').notNull(),
		heading: text('heading'),
		body: text('body'),
		imageUrl: text('image_url'),
		sort: integer('sort').notNull().default(0),
		updatedAt: text('updated_at').default(sql`(datetime('now'))`)
	},
	(table) => [
		index('page_sections_page_locale_idx').on(table.page, table.locale),
		index('page_sections_key_idx').on(table.key)
	]
);

// ── RBAC ──

export const users = sqliteTable(
	'users',
	{
		id: integer('id').primaryKey({ autoIncrement: true }),
		email: text('email').notNull().unique(),
		name: text('name').notNull(),
		passwordHash: text('password_hash').notNull(), // "saltHex$hashHex" (PBKDF2-SHA256)
		status: text('status').notNull().default('active'), // active | suspended
		createdAt: text('created_at').default(sql`(datetime('now'))`)
	},
	(table) => [index('users_email_idx').on(table.email)]
);

export const roles = sqliteTable('roles', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull()
});

export const permissions = sqliteTable('permissions', {
	id: integer('id').primaryKey({ autoIncrement: true }),
	slug: text('slug').notNull().unique(),
	name: text('name').notNull()
});

export const userRoles = sqliteTable(
	'user_roles',
	{
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		roleId: integer('role_id')
			.notNull()
			.references(() => roles.id, { onDelete: 'cascade' })
	},
	(table) => [primaryKey({ columns: [table.userId, table.roleId] })]
);

export const rolePermissions = sqliteTable(
	'role_permissions',
	{
		roleId: integer('role_id')
			.notNull()
			.references(() => roles.id, { onDelete: 'cascade' }),
		permissionId: integer('permission_id')
			.notNull()
			.references(() => permissions.id, { onDelete: 'cascade' })
	},
	(table) => [primaryKey({ columns: [table.roleId, table.permissionId] })]
);

export const sessions = sqliteTable(
	'sessions',
	{
		tokenHash: text('token_hash').primaryKey(), // SHA-256 hex of the opaque token
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: text('expires_at').notNull() // datetime('now')-comparable string
	},
	(table) => [index('sessions_user_idx').on(table.userId)]
);
