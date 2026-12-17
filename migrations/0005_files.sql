-- Tickets that belong to a trip. A row can hold 2 MB at most, so a file is cut into parts, as base64 text.
create table "file" (
  "id" text not null primary key,
  "owner" text not null,
  "trip" text not null,
  "type" text not null,
  "size" integer not null,
  foreign key ("owner", "trip") references "trip" ("user", "id") on delete cascade
);
create index "file_trip_idx" on "file" ("owner", "trip");
create table "file_part" (
  "file" text not null references "file" ("id") on delete cascade,
  "n" integer not null,
  "data" text not null,
  primary key ("file", "n")
);
