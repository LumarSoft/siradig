CREATE TABLE `document_files` (
	`document_id` varchar(36) character set ascii collate ascii_bin NOT NULL,
	`content` mediumblob NOT NULL,
	CONSTRAINT `document_files_document_id` PRIMARY KEY(`document_id`)
);
--> statement-breakpoint
CREATE TABLE `documents` (
	`id` varchar(36) character set ascii collate ascii_bin NOT NULL,
	`user_id` varchar(36) character set ascii collate ascii_bin NOT NULL,
	`category` enum('rent','health','education','domestic') NOT NULL,
	`source` enum('qr','qr-edited','manual') NOT NULL,
	`issuer_cuit` varchar(11),
	`receipt_type` int,
	`point_of_sale` int,
	`receipt_number` int,
	`issue_date` date,
	`period_month` smallint,
	`amount` decimal(14,2),
	`currency` varchar(8),
	`receiver_doc_type` int,
	`receiver_doc` varchar(20),
	`file_name` varchar(255),
	`file_type` varchar(32),
	`confirmed_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `documents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `login_tokens` (
	`token_hash` varchar(64) character set ascii collate ascii_bin NOT NULL,
	`email` varchar(254) character set ascii collate ascii_bin NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`used_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `login_tokens_token_hash` PRIMARY KEY(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`user_id` varchar(36) character set ascii collate ascii_bin NOT NULL,
	`monthly_gross` bigint NOT NULL,
	`spouse` boolean NOT NULL,
	`children` smallint NOT NULL,
	`cuil` varchar(11),
	`pays_rent` boolean NOT NULL,
	`owns_property` boolean NOT NULL,
	`pays_health` boolean NOT NULL,
	`pays_education` boolean NOT NULL,
	`pays_domestic` boolean NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `profiles_user_id` PRIMARY KEY(`user_id`)
);
--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`id` varchar(64) character set ascii collate ascii_bin NOT NULL,
	`hits` int NOT NULL,
	`reset_at` datetime(3) NOT NULL,
	CONSTRAINT `rate_limits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` varchar(64) character set ascii collate ascii_bin NOT NULL,
	`user_id` varchar(36) character set ascii collate ascii_bin NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `sessions_token_hash` PRIMARY KEY(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) character set ascii collate ascii_bin NOT NULL,
	`email` varchar(254) character set ascii collate ascii_bin NOT NULL,
	`data_consent_version` varchar(32),
	`data_consent_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `waitlist` (
	`email` varchar(254) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `waitlist_email` PRIMARY KEY(`email`)
);
--> statement-breakpoint
ALTER TABLE `document_files` ADD CONSTRAINT `document_files_document_id_documents_id_fk` FOREIGN KEY (`document_id`) REFERENCES `documents`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `documents` ADD CONSTRAINT `documents_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `profiles` ADD CONSTRAINT `profiles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `documents_user_idx` ON `documents` (`user_id`);--> statement-breakpoint
CREATE INDEX `login_tokens_expires_idx` ON `login_tokens` (`expires_at`);--> statement-breakpoint
CREATE INDEX `login_tokens_email_idx` ON `login_tokens` (`email`);--> statement-breakpoint
CREATE INDEX `rate_limits_reset_idx` ON `rate_limits` (`reset_at`);--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_expires_idx` ON `sessions` (`expires_at`);