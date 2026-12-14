ALTER TABLE `leads` ADD `status` text DEFAULT 'new' NOT NULL;--> statement-breakpoint
CREATE INDEX `leads_status_idx` ON `leads` (`status`);--> statement-breakpoint
-- Existing inquiries are treated as already opened.
UPDATE `leads` SET `status` = 'read';--> statement-breakpoint
INSERT OR IGNORE INTO `permissions` (`slug`, `name`) VALUES
	('leads.write', 'Update contact inquiry status');--> statement-breakpoint
INSERT OR IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
	SELECT `roles`.`id`, `permissions`.`id` FROM `roles`, `permissions`
	WHERE `roles`.`slug` = 'admin' AND `permissions`.`slug` = 'leads.write';--> statement-breakpoint
INSERT OR IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
	SELECT `roles`.`id`, `permissions`.`id` FROM `roles`, `permissions`
	WHERE `roles`.`slug` = 'staff' AND `permissions`.`slug` = 'leads.write';
