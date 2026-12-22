CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"username" varchar(32) NOT NULL UNIQUE,
	"password_hash" text NOT NULL,
	"nickname" varchar(32) NOT NULL,
	"avatar_url" text,
	"bio" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
