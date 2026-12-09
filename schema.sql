-- Run this once in Hostinger hPanel -> Databases -> phpMyAdmin -> SQL tab
CREATE TABLE IF NOT EXISTS game_records (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  game_date DATE NOT NULL,
  recorded_at VARCHAR(40) NOT NULL,
  num_players TINYINT UNSIGNED NOT NULL,
  rate DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
  payload LONGTEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_recorded_at (recorded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
