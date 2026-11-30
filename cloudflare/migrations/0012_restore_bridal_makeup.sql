UPDATE service_catalog_overrides
SET is_deleted = 0, updated_at = datetime('now')
WHERE service_id = 'bridal-makeup' AND is_deleted = 1;
