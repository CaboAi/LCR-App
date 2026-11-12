import type { supabase } from "../lib/supabase";
import type {
  Commission,
  CommissionInsert,
  CommissionUpdate,
  Database,
  Rating,
  RatingCategory,
  RatingInsert,
  RatingUpdate,
} from "./database";
import type { Database as GeneratedDatabase } from "./database.generated";

type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
    ? true
    : false;
type Assert<T extends true> = T;
type Generated = GeneratedDatabase["public"]["Tables"];
type Tables = Database["public"]["Tables"];

type SchemaContracts = [
  Assert<Equal<Commission, Generated["commissions"]["Row"]>>,
  Assert<Equal<CommissionInsert, Generated["commissions"]["Insert"]>>,
  Assert<Equal<CommissionUpdate, Generated["commissions"]["Update"]>>,
  Assert<
    Equal<
      Tables["commissions"]["Relationships"],
      Generated["commissions"]["Relationships"]
    >
  >,
  Assert<Equal<Rating, Generated["ratings"]["Row"]>>,
  Assert<Equal<RatingInsert, Generated["ratings"]["Insert"]>>,
  Assert<Equal<RatingUpdate, Generated["ratings"]["Update"]>>,
  Assert<
    Equal<
      Tables["ratings"]["Relationships"],
      Generated["ratings"]["Relationships"]
    >
  >,
  Assert<
    Equal<
      RatingCategory,
      GeneratedDatabase["public"]["Enums"]["rating_category"]
    >
  >,
];

// Compile-only contracts: this module is never imported by the application.
export async function ratingCommissionContracts(client: typeof supabase) {
  const schemaContracts: SchemaContracts = [
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
    true,
  ];
  void schemaContracts;

  const commissionInsert: CommissionInsert = {
    lease_id: "lease",
    agent_id: "agent",
    amount_mxn: 100,
  };
  // @ts-expect-error Commissions are read-only for the frontend client.
  client.from("commissions").insert(commissionInsert);
  // @ts-expect-error Commission changes are reserved for trusted server code.
  client.from("commissions").update({ lease_id: "lease" });
  // @ts-expect-error A property_id is not a commission column.
  const invalidUpdate: CommissionUpdate = { property_id: "property" };
  const validUpdate: CommissionUpdate = { lease_id: "lease" };
  void [invalidUpdate, validUpdate];

  client.from("ratings").insert({
    rater_id: "rater",
    category: "property",
    rating: 5,
    property_id: null,
  });
  client.from("ratings").update({ category: "renter", comment: null });
  // @ts-expect-error Category is a generated database enum.
  client.from("ratings").update({ category: "landlord" });
  // @ts-expect-error A rating requires its score and rater.
  client.from("ratings").insert({ category: "property" });
  // @ts-expect-error Ratings have no lease ID column.
  client.from("ratings").update({ lease_id: "lease" });

  const { data: commission } = await client
    .from("commissions")
    .select("lease:leases(id,property:properties(id,address))")
    .maybeSingle();
  const address: string | undefined = commission?.lease?.property?.address;
  void address;
  // @ts-expect-error Lease joins do not expose private account contacts.
  void commission?.lease?.property?.email;

  const { data: rating } = await client
    .from("ratings")
    .select("rater:profiles!ratings_rater_id_fkey(id,full_name)")
    .maybeSingle();
  const name: string | null | undefined = rating?.rater?.full_name;
  void name;
  // @ts-expect-error A display profile does not expose private email.
  void rating?.rater?.email;
}
