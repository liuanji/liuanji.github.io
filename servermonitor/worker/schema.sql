-- One row per published JSON file. WITHOUT ROWID avoids a separate primary-key
-- index, which D1 would count as an extra row written on every upsert.
CREATE TABLE IF NOT EXISTS files (
  name TEXT PRIMARY KEY,
  body TEXT NOT NULL,
  updated_at INTEGER NOT NULL
) WITHOUT ROWID;

-- At most one reservation per GPU. An expired row stays until the GPU is
-- reserved again, which overwrites it, so a reservation costs one row written.
CREATE TABLE IF NOT EXISTS reservations (
  host TEXT NOT NULL,
  gpu INTEGER NOT NULL,
  user TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  PRIMARY KEY (host, gpu)
) WITHOUT ROWID;

-- Each person's scrapbook of their bakery cat: moments is a JSON object of when
-- she first did each thing (unix ms), and count how many it holds. One row per
-- person, so reading everyone's count costs as many rows as there are people.
CREATE TABLE IF NOT EXISTS scrapbooks (
  user TEXT PRIMARY KEY,
  moments TEXT NOT NULL,
  count INTEGER NOT NULL
) WITHOUT ROWID;
