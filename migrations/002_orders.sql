CREATE TABLE orders (
  id bigserial PRIMARY KEY,
  customer_id integer NOT NULL REFERENCES customers(id),
  total_cents integer NOT NULL,
  status text NOT NULL DEFAULT 'placed',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_items (
  order_id bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id integer NOT NULL REFERENCES menu_items(id),
  qty integer NOT NULL,
  price_cents integer NOT NULL
);

CREATE INDEX idx_orders_customer_id ON orders (customer_id);

CREATE INDEX idx_order_items_order_id ON order_items (order_id);
