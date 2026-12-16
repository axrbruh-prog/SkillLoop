CREATE TABLE v2_limits (key TEXT PRIMARY KEY NOT NULL, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX v2_limits_expiry ON v2_limits(expires);
--> statement-breakpoint
CREATE TABLE v2_demo (token TEXT PRIMARY KEY NOT NULL, uid INTEGER NOT NULL, state TEXT NOT NULL, expires INTEGER NOT NULL, version INTEGER DEFAULT 0 NOT NULL);
--> statement-breakpoint
CREATE INDEX v2_demo_expiry ON v2_demo(expires);
