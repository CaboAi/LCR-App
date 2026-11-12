import type { supabase } from "../lib/supabase";
import type { ProfileAccount, Property } from "./database";

// Compile-only contracts: this module is never imported by the application.
export async function profileListingContracts(client: typeof supabase) {
  client.from("profiles").update({ bio: null, avatar_url: null });
  client.from("profile_accounts").update({
    role: "landlord",
    first_name: null,
    last_name: null,
    phone_number: null,
  });

  // @ts-expect-error Display names are maintained by the atomic profile RPC.
  client.from("profiles").update({ full_name: "Forged name" });
  // @ts-expect-error Public profile identity cannot be reassigned.
  client.from("profiles").update({ id: "other-account" });
  // @ts-expect-error Account email is maintained by Auth synchronization.
  client.from("profile_accounts").update({ email: "forged@example.invalid" });
  // @ts-expect-error Private account identity cannot be reassigned.
  client.from("profile_accounts").update({ id: "other-account" });
  // @ts-expect-error Creation timestamps are server maintained.
  client.from("profile_accounts").update({ created_at: "2026-01-01" });
  // @ts-expect-error Update timestamps are server maintained.
  client.from("profile_accounts").update({ updated_at: "2026-01-01" });
  // @ts-expect-error Only the generated account roles are supported.
  client.from("profile_accounts").update({ role: "administrator" });

  const nullablePhotos: Property["photos"] = null;
  const nullableAmenities: Property["amenities"] = null;
  client.from("properties").insert({
    landlord_id: "owner-id",
    address: "Example address",
    city: "Example city",
    property_type: "apartment",
    bedrooms: 1,
    bathrooms: 1,
    monthly_rent_mxn: 10000,
    photos: nullablePhotos,
    amenities: nullableAmenities,
  });
  client.from("properties").update({ photos: null, amenities: null });
  // @ts-expect-error Ownership is not part of the client update grant.
  client.from("properties").update({ landlord_id: "other" });
  // @ts-expect-error Agent assignment is not part of the client update grant.
  client.from("properties").update({ agent_id: "other" });
  // @ts-expect-error Listing identity cannot be reassigned.
  client.from("properties").update({ id: "other" });
  // @ts-expect-error A listing insert requires its owner and required terms.
  client.from("properties").insert({ address: "Incomplete listing" });
  // @ts-expect-error Listing workflow status comes from the generated enum.
  client.from("properties").update({ status: "invented-status" });

  const { data: listing } = await client
    .from("properties")
    .select("photos,amenities")
    .maybeSingle();
  // @ts-expect-error Database photos can be null and require caller handling.
  const requiredPhotos: string[] | undefined = listing?.photos;
  // @ts-expect-error Database amenities can be null and require caller handling.
  const requiredAmenities: string[] | undefined = listing?.amenities;
  void requiredPhotos;
  void requiredAmenities;

  const { data: account } = await client
    .from("profile_accounts")
    .select("id,email,profiles!inner(id,full_name,bio,avatar_url)")
    .maybeSingle();
  const displayId: string | undefined = account?.profiles.id;
  const ownEmail: ProfileAccount["email"] | undefined = account?.email;
  void displayId;
  void ownEmail;
  // @ts-expect-error Display profile joins never expose account email.
  void account?.profiles.email;
  // @ts-expect-error The profile relationship is one-to-one, not an array.
  void account?.profiles[0];

  client.rpc("update_my_profile", {
    p_profile_id: "own-account",
    p_first_name: null,
    p_last_name: null,
    p_phone_number: null,
    p_bio: null,
  });
}
