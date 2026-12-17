-- A trip can have several cities now, and each of them can have a plan online. `part` says which one it is.
-- Trips from before had one city, and its part has the id of the trip.
create table "published_new" (
  "id" text not null primary key,
  "owner" text not null,
  "trip" text not null,
  "part" text not null,
  "city" text not null,
  "name" text not null,
  "intro" text not null,
  "days" text not null,
  "status" text not null default 'waiting',
  "updated" integer not null,
  unique ("owner", "trip", "part"),
  foreign key ("owner", "trip") references "trip" ("user", "id") on delete cascade
);
insert into "published_new" ("id", "owner", "trip", "part", "city", "name", "intro", "days", "status", "updated")
  select "id", "owner", "trip", "trip", "city", "name", "intro", "days", "status", "updated" from "published";
drop table "published";
alter table "published_new" rename to "published";
create index "published_city_idx" on "published" ("status", "city", "updated");
