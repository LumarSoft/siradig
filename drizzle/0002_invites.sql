CREATE TABLE `invites` (
	`code_hash` varchar(64) character set ascii collate ascii_bin NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`closed_at` datetime(3),
	CONSTRAINT `invites_code_hash` PRIMARY KEY(`code_hash`)
);
--> statement-breakpoint
ALTER TABLE `login_tokens` ADD `invited` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `invited_at` datetime(3);