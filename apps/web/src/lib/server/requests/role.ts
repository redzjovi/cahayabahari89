import { z } from 'zod';
import { slugRule } from './common';

export const rolesSortSchema = z
	.enum(['slug_asc', 'slug_desc', 'name_asc', 'name_desc', 'users_asc', 'users_desc', 'permissions_asc', 'permissions_desc'])
	.default('slug_asc');

export const rolesFilterSchema = z.object({
	slug: z.string().trim().min(1).max(100).optional(),
	name: z.string().trim().min(1).max(100).optional(),
	permissions: z.string().trim().min(1).max(2000).optional()
});

export const storeRoleSchema = z.object({
	slug: slugRule,
	name: z.string().min(2).max(100),
	permissions: z.array(z.string()).default([])
});
export type StoreRole = z.infer<typeof storeRoleSchema>;

export const updateRoleSchema = z.object({
	name: z.string().min(2).max(100).optional(),
	permissions: z.array(z.string()).optional()
});
export type UpdateRole = z.infer<typeof updateRoleSchema>;
