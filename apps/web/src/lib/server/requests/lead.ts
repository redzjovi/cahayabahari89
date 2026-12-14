import { z } from 'zod';

export const contactSchema = z.object({
	name: z.string().min(2).max(100),
	email: z.string().email(),
	company: z.string().max(150).optional(),
	volume: z.string().max(60).optional(),
	message: z.string().min(10).max(2000)
});
export type ContactInput = z.infer<typeof contactSchema>;

export const leadsStatusSchema = z.enum(['new', 'read', 'contacted', 'won', 'lost']);
export type LeadStatus = z.infer<typeof leadsStatusSchema>;

export const leadsViewSchema = z.enum(['active', 'archived', 'trash']).default('active');
export type LeadsView = z.infer<typeof leadsViewSchema>;

export const leadsSortSchema = z
	.enum(['created_asc', 'created_desc', 'name_asc', 'name_desc', 'email_asc', 'email_desc', 'status_asc', 'status_desc'])
	.default('created_desc');

export const leadsFilterSchema = z.object({
	name: z.string().trim().min(1).max(200).optional(),
	email: z.string().trim().min(1).max(254).optional(),
	company: z.string().trim().min(1).max(150).optional(),
	message: z.string().trim().min(1).max(2000).optional(),
	statuses: z.string().trim().min(1).max(200).optional(),
	from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
	to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
});

export const updateLeadSchema = z.object({
	status: leadsStatusSchema
});

export const bulkLeadSchema = z
	.object({
		ids: z.array(z.number().int().positive()).min(1).max(500),
		status: leadsStatusSchema.optional(),
		action: z.enum(['archive', 'unarchive', 'trash', 'restore']).optional()
	})
	.refine((value) => (value.status ? 1 : 0) + (value.action ? 1 : 0) === 1, {
		message: 'Provide exactly one of status or action'
	});

export const bulkDeleteLeadSchema = z.object({
	ids: z.array(z.number().int().positive()).min(1).max(500)
});
