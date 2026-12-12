CREATE TABLE `reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`product_id` integer NOT NULL,
	`author_name` text NOT NULL,
	`rating` integer NOT NULL,
	`body` text NOT NULL,
	`locale` text DEFAULT 'id' NOT NULL,
	`source` text DEFAULT 'manual' NOT NULL,
	`source_url` text,
	`reviewed_at` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` text DEFAULT (datetime('now')),
	`updated_at` text DEFAULT (datetime('now')),
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `reviews_product_status_idx` ON `reviews` (`product_id`,`status`);--> statement-breakpoint
CREATE INDEX `reviews_status_idx` ON `reviews` (`status`);--> statement-breakpoint
INSERT OR IGNORE INTO `permissions` (`slug`, `name`) VALUES
	('reviews.read', 'View product reviews'),
	('reviews.write', 'Create/update product reviews');--> statement-breakpoint
INSERT OR IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
	SELECT `roles`.`id`, `permissions`.`id` FROM `roles`, `permissions`
	WHERE `roles`.`slug` = 'admin' AND `permissions`.`slug` IN ('reviews.read', 'reviews.write');--> statement-breakpoint
INSERT OR IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
	SELECT `roles`.`id`, `permissions`.`id` FROM `roles`, `permissions`
	WHERE `roles`.`slug` = 'staff' AND `permissions`.`slug` IN ('reviews.read', 'reviews.write');--> statement-breakpoint
INSERT OR IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
	SELECT `roles`.`id`, `permissions`.`id` FROM `roles`, `permissions`
	WHERE `roles`.`slug` = 'viewer' AND `permissions`.`slug` = 'reviews.read';
