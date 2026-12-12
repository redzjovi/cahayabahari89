import { z } from 'zod';
import { paginationQuerySchema, slugRule } from './common';

export const permissionsSortSchema = z.enum(['slug_asc', 'slug_desc', 'name_asc', 'name_desc']).default('slug_asc');

export const permissionsQuerySchema = paginationQuerySchema.extend({
	sort: permissionsSortSchema,
	q: z.string().trim().optional()
});

export const storePermissionSchema = z.object({ slug: slugRule, name: z.string().min(2).max(100) });
export type StorePermission = z.infer<typeof storePermissionSchema>;

export const updatePermissionSchema = z.object({ name: z.string().min(2).max(100) });
export type UpdatePermission = z.infer<typeof updatePermissionSchema>;
