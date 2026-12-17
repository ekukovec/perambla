-- Planning a trip together. `rev` counts the changes, so that two people saving at once don't overwrite each other.
-- `invite` is the secret in the link that lets people join.
alter table "trip" add column "rev" integer not null default 0;
alter table "trip" add column "invite" text;
create unique index "trip_invite_idx" on "trip" ("invite");
create index "trip_id_idx" on "trip" ("id");

-- The people on someone else's trip. The one who made it, `owner`, isn't in here.
create table "member" (
  "owner" text not null,
  "trip" text not null,
  "user" text not null references "user" ("id") on delete cascade,
  "joined" integer not null,
  primary key ("user", "trip"),
  foreign key ("owner", "trip") references "trip" ("user", "id") on delete cascade
);
create index "member_trip_idx" on "member" ("owner", "trip");
