export const LEAD_STATUSES = ['new', 'read', 'contacted', 'won', 'lost'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
