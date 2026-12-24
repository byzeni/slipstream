ALTER TABLE `programmes` ADD `is_new` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `rules` ADD `only_new` integer DEFAULT false NOT NULL;