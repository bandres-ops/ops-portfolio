CREATE TABLE IF NOT EXISTS event_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events_base(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  discount_type VARCHAR(20) NOT NULL,
  discount_value DECIMAL(10,2) NOT NULL,
  usage_limit INTEGER,
  times_used INTEGER NOT NULL DEFAULT 0,
  valid_from TIMESTAMP,
  valid_until TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT discount_type_check CHECK (discount_type IN ('percentage', 'fixed')),
  CONSTRAINT discount_value_check CHECK (discount_value > 0),
  UNIQUE(event_id, code)
);

CREATE INDEX IF NOT EXISTS idx_event_coupons_event_id ON event_coupons(event_id);
CREATE INDEX IF NOT EXISTS idx_event_coupons_code ON event_coupons(code);
