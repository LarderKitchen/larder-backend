CREATE TABLE customers (
  id serial PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE menu_items (
  id serial PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  price_cents integer NOT NULL,
  week_slot smallint NOT NULL CHECK (week_slot >= 0 AND week_slot <= 3),
  active boolean NOT NULL DEFAULT true
);
