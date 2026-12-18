-- When the maker changes the text of a plan that's online, the plan stays online as it was.
-- The new name, intro and photo wait in `next` (JSON, with their own status) until they're checked.
alter table "published" add column "next" text;
