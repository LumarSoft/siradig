ALTER TABLE `documents` ADD `kind` enum('services','tools','salary','contribution');--> statement-breakpoint
ALTER TABLE `documents` ADD `loaded_as` varchar(64) character set ascii collate ascii_bin;