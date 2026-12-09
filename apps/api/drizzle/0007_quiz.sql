CREATE TABLE `quiz` (
	`user_id` text NOT NULL,
	`language` text NOT NULL,
	`level` text NOT NULL,
	`number` integer NOT NULL,
	`title` text NOT NULL,
	`lessons` text NOT NULL,
	`topics` text NOT NULL,
	`questions` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`user_id`, `language`, `level`, `number`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `quiz_attempt` (
	`user_id` text NOT NULL,
	`id` text NOT NULL,
	`language` text NOT NULL,
	`level` text NOT NULL,
	`quiz` integer NOT NULL,
	`finished_at` integer NOT NULL,
	`answers` text NOT NULL,
	`marked_at` integer,
	`received_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`user_id`, `id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `quiz_attempt_quiz_idx` ON `quiz_attempt` (`user_id`,`language`,`level`,`quiz`);