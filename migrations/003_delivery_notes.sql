ALTER TABLE orders ADD COLUMN delivery_note text;
ALTER TABLE orders ADD COLUMN channel text NOT NULL DEFAULT 'web';
