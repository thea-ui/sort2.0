-- Link offenses to the report that triggered them and persist the exact
-- sanction so the reporter's activity detail can explain what happened.
ALTER TABLE "offenses"
  ADD COLUMN "report_id" TEXT,
  ADD COLUMN "offense_level" INTEGER,
  ADD COLUMN "points_deducted" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "suspension_hours" INTEGER;

CREATE INDEX "offenses_report_id_idx" ON "offenses"("report_id");
