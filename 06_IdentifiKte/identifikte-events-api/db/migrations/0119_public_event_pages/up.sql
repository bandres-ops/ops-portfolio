-- Additive event-page configuration. Existing events remain unpublished and
-- retain their existing registration/public-event behavior.
CREATE TABLE public_event_pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  event_id UUID NOT NULL,
  draft_content JSONB NOT NULL DEFAULT '{}'::jsonb,
  published_snapshot JSONB,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  published_revision BIGINT NOT NULL DEFAULT 0,
  draft_revision BIGINT NOT NULL DEFAULT 0,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT public_event_pages_event_fk FOREIGN KEY (event_id, organization_id)
    REFERENCES events_base (id, organization_id) ON DELETE RESTRICT,
  CONSTRAINT public_event_pages_one_per_event UNIQUE (event_id),
  CONSTRAINT public_event_pages_id_org_event_unique UNIQUE (id, organization_id, event_id),
  CONSTRAINT public_event_pages_published_state_check CHECK (
    (published_snapshot IS NULL AND published_at IS NULL)
    OR (published_snapshot IS NOT NULL AND published_at IS NOT NULL)
  )
);

CREATE INDEX public_event_pages_published_idx
  ON public_event_pages (organization_id, event_id) WHERE published_snapshot IS NOT NULL;

ALTER TABLE public_event_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public_event_pages FORCE ROW LEVEL SECURITY;
CREATE POLICY public_event_pages_tenant_policy ON public_event_pages
  USING (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid)
  WITH CHECK (current_setting('app.is_superadmin', TRUE) = '1' OR organization_id = NULLIF(current_setting('app.current_org_id', TRUE), '')::uuid);
CREATE POLICY public_event_pages_public_read ON public_event_pages FOR SELECT
  USING (is_published AND published_snapshot IS NOT NULL AND NULLIF(current_setting('app.current_org_id', TRUE), '') IS NULL);

-- Finished events remain readable only when an organization explicitly
-- published a page for them. Existing events continue to use the prior policy.
CREATE POLICY published_page_events_public_read ON events_base FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public_event_pages p
    WHERE p.event_id = events_base.id
      AND p.organization_id = events_base.organization_id
      AND p.is_published = TRUE
      AND p.published_snapshot IS NOT NULL
  ));
