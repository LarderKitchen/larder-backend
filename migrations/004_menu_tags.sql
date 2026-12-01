CREATE TABLE menu_tags (
  menu_item_id integer NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  tag text NOT NULL,
  PRIMARY KEY (menu_item_id, tag)
);
