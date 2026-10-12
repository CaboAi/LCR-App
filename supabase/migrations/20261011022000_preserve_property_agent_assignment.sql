-- FK actions execute with elevated table authority and can bypass invoker guards.
-- A trusted operation must explicitly unassign an agent before deleting their profile.
ALTER TABLE public.properties
  DROP CONSTRAINT properties_agent_id_fkey,
  ADD CONSTRAINT properties_agent_id_fkey FOREIGN KEY (agent_id)
    REFERENCES public.profiles(id) ON DELETE RESTRICT;
