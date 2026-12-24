insert into shop_items (id, kind, name, price_coins, period, active, ordinal) values
  ('portrait_mali', 'character', 'มะลิ', 0, 'once', true, 20),
  ('portrait_jin', 'character', 'จิน', 0, 'once', true, 21),
  ('portrait_mint', 'character', 'มิ้นท์', 300, 'once', true, 22),
  ('portrait_nont', 'character', 'นนท์', 300, 'once', true, 23),
  ('portrait_aria', 'character', 'อาเรีย', 300, 'once', true, 24),
  ('portrait_alex', 'character', 'อเล็กซ์', 300, 'once', true, 25),
  ('portrait_yuna', 'character', 'ยูนา', 300, 'once', true, 26),
  ('portrait_kai', 'character', 'ไค', 300, 'once', true, 27),
  ('portrait_rose', 'character', 'โรส', 300, 'once', true, 28),
  ('portrait_win', 'character', 'วิน', 300, 'once', true, 29),
  ('portrait_zoe', 'character', 'โซอี้', 300, 'once', true, 30),
  ('portrait_leo', 'character', 'ลีโอ', 300, 'once', true, 31),
  ('portrait_lin', 'character', 'หลิน', 300, 'once', true, 32),
  ('portrait_ren', 'character', 'เรน', 300, 'once', true, 33),
  ('portrait_ella', 'character', 'เอลล่า', 300, 'once', true, 34),
  ('portrait_pixie', 'character', 'พิกซี่', 300, 'once', true, 35)
on conflict (id) do nothing;
