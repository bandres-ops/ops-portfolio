-- This rollback only removes the additive retention metadata tables.
-- It must not be used as a data purge mechanism.
DROP TABLE IF EXISTS retention_runs;
DROP TABLE IF EXISTS retention_legal_holds;
