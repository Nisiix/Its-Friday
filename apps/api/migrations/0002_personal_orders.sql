-- Ordini registrati da un singolo utente, fuori da qualsiasi gruppo: visibili solo al loro autore.
CREATE TABLE IF NOT EXISTS personal_orders (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE, body TEXT NOT NULL CHECK(json_valid(body)), meal_date TEXT GENERATED ALWAYS AS (json_extract(body,'$.mealDate')) STORED, CHECK(json_type(body,'$.priceCents')='integer' AND json_extract(body,'$.priceCents')>=0), CHECK(json_extract(body,'$.stars') BETWEEN 1 AND 5));
CREATE INDEX IF NOT EXISTS personal_order_date ON personal_orders(user_id,meal_date DESC);
