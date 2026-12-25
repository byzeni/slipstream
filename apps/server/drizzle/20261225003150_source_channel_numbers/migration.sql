ALTER TABLE `channels` ADD `sub_number` integer;--> statement-breakpoint
ALTER TABLE `sources` ADD `use_source_numbers` integer DEFAULT false NOT NULL;