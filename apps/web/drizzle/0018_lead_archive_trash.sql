ALTER TABLE `leads` ADD `archived_at` text;--> statement-breakpoint
ALTER TABLE `leads` ADD `deleted_at` text;--> statement-breakpoint
CREATE INDEX `leads_archived_idx` ON `leads` (`archived_at`);--> statement-breakpoint
CREATE INDEX `leads_deleted_idx` ON `leads` (`deleted_at`);--> statement-breakpoint
INSERT OR IGNORE INTO `permissions` (`slug`, `name`) VALUES
	('leads.delete', 'Permanently delete contact inquiries');--> statement-breakpoint
INSERT OR IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
	SELECT `roles`.`id`, `permissions`.`id` FROM `roles`, `permissions`
	WHERE `roles`.`slug` = 'admin' AND `permissions`.`slug` = 'leads.delete';
