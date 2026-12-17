-- Plans that people put online. Each is a copy: the trip's dates, hotel and times never get in here.
-- `status` is waiting until a person has checked it, then live or refused.
create table "published" (
  "id" text not null primary key,
  "owner" text not null,
  "trip" text not null,
  "city" text not null,
  "name" text not null,
  "intro" text not null,
  "days" text not null,
  "status" text not null default 'waiting',
  "updated" integer not null,
  unique ("owner", "trip"),
  foreign key ("owner", "trip") references "trip" ("user", "id") on delete cascade
);
create index "published_city_idx" on "published" ("status", "city", "updated");
