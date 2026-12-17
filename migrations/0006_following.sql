-- People with a plan online have a page that others can follow. `photo` is a copy that was checked together with the
-- plan, and only there if they wanted it. `key` is the name in plain letters, to search for.
alter table "published" add column "photo" text;
alter table "published" add column "key" text not null default '';
update "published" set "key" = lower("name");
create index "published_owner_idx" on "published" ("owner", "status");

create table "follow" (
  "follower" text not null references "user" ("id") on delete cascade,
  "followed" text not null references "user" ("id") on delete cascade,
  "since" integer not null,
  primary key ("follower", "followed")
);
create index "follow_followed_idx" on "follow" ("followed");
