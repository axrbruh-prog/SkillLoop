CREATE TABLE `pictures` (
	`uid` integer PRIMARY KEY NOT NULL,
	`data` text NOT NULL,
	`revision` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token` text PRIMARY KEY NOT NULL,
	`uid` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `swaps` (
	`id` integer PRIMARY KEY NOT NULL,
	`pair` text NOT NULL,
	`sender` integer NOT NULL,
	`recipient` integer NOT NULL,
	`agreement` text NOT NULL,
	`status` text DEFAULT 'Pending',
	`firstConfirmation` integer,
	`created` integer,
	`updated` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `active_pair` ON `swaps` (`pair`) WHERE status IN ('Pending','Accepted');--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY NOT NULL,
	`email` text,
	`salt` text,
	`hash` text,
	`profile` text,
	`demo` integer DEFAULT 0
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);