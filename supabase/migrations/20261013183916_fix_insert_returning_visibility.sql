-- INSERT ... RETURNING must authorize the new row directly. A STABLE lookup
-- helper sees the statement's earlier snapshot and cannot find that row yet.
CREATE POLICY app_listing_authority_read ON public.properties
FOR SELECT TO authenticated USING (
  lcr_private.app_actor() AND auth.uid() IN (landlord_id,agent_id)
);

ALTER POLICY app_lead_read ON public.leads USING (
  lcr_private.app_actor()
  AND (renter_id=auth.uid() OR lcr_private.can_manage_property(property_id))
);
