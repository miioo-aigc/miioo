ALTER TABLE mio_canvases
  ADD COLUMN IF NOT EXISTS edit_token text,
  ADD COLUMN IF NOT EXISTS edit_until timestamptz;
