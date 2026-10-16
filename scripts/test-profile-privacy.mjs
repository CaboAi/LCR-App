import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { uploadPair, finalize } from "./test-lease-lifecycle.mjs";

const source = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const migration =
  "supabase/migrations/20261016004001_profile_contact_privacy.sql";
const db = new PGlite();
let checks = 0;
async function check(name, test) {
  await test();
  console.log(`PASS ${++checks}: ${name}`);
}
const id = (kind, n) =>
  `${kind}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const owner = id(1, 1),
  agent = id(1, 2),
  renter = id(1, 3),
  outsider = id(1, 4);
const property = id(4, 1),
  lead = id(3, 1),
  lease = id(2, 1);
async function actor(
  user,
  sql,
  values = [],
  role = user ? "authenticated" : "anon",
  anonymous = false,
) {
  await db.exec("BEGIN");
  try {
    await db.query("SELECT set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: user, role, is_anonymous: anonymous }),
    ]);
    await db.exec(`SET LOCAL ROLE ${role}`);
    const result = await db.query(sql, values);
    await db.exec("COMMIT");
    return result.rows;
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}
async function apply(path) {
  await db.exec("BEGIN");
  try {
    await db.exec(source(path));
    await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}
try {
  await db.exec(source("supabase/tests/fixtures/demo-foundation.sql"));
  // Reproduce provider default grants; the new table must explicitly revoke them.
  await db.exec(
    "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated",
  );
  for (const name of [
    "20261010000000_restrict_payment_client_writes",
    "20261011000000_private_lease_downloads",
    "20261011010000_immutable_lease_uploads",
    "20261011021000_server_managed_lease_terms",
    "20261011022000_preserve_property_agent_assignment",
    "20261012010000_finalize_lease_signature",
    "20261012020000_property_photo_authorization",
  ])
    await apply(`supabase/migrations/${name}.sql`);
  await apply("supabase/demo/reconcile-app-schema.sql");
  for (const name of [
    "20261012030000_two_party_lease_signing",
    "20261012040000_remove_payments",
    "20261013183916_fix_insert_returning_visibility",
    "20261014024950_trusted_photo_cleanup",
  ])
    await apply(`supabase/migrations/${name}.sql`);
  for (const [user, role, name] of [
    [owner, "landlord", "Owner Person"],
    [agent, "agent", "Agent Person"],
    [renter, "renter", "Renter Person"],
    [outsider, "renter", "Outside Person"],
  ]) {
    await db.query(
      "INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3)",
      [
        user,
        `${user}@example.invalid`,
        JSON.stringify({ role, full_name: name }),
      ],
    );
    await db.query("UPDATE public.profiles SET phone_number=$2 WHERE id=$1", [
      user,
      `private-${role}-${user}`,
    ]);
  }
  await db.query(
    "INSERT INTO public.properties(id,landlord_id,agent_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn) VALUES($1,$2,$3,'Test','Cabo','apartment',1,1,15000)",
    [property, owner, agent],
  );
  await db.query(
    "INSERT INTO public.leads(id,property_id,renter_id) VALUES($1,$2,$3)",
    [lead, property, renter],
  );
  await db.query(
    "INSERT INTO public.leases(id,property_id,renter_id,start_date,end_date,monthly_rent) VALUES($1,$2,$3,'2026-10-15','2027-10-14',15000)",
    [lease, property, renter],
  );
  const before = (await db.query("SELECT * FROM public.profiles ORDER BY id"))
    .rows;
  const snapshot = (
    await db.query("SELECT contract_snapshot FROM public.leases WHERE id=$1", [
      lease,
    ])
  ).rows[0];
  await check(
    "rollout refuses an open gate and an unknown profile schema without partial changes",
    async () => {
      for (const change of [
        "UPDATE lcr_private.lease_signing_settings SET demo_enabled=true",
        "ALTER TABLE public.profiles ADD COLUMN unreviewed_contact text",
        "CREATE TRIGGER unreviewed_profile_hook BEFORE DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION lcr_private.guard_account_deletion()",
      ]) {
        await db.exec("BEGIN");
        await db.exec(change);
        await assert.rejects(
          db.exec(source(migration)),
          /Close the signing gate|Unexpected profile schema/,
        );
        await db.exec("ROLLBACK");
        assert.equal(
          (await db.query("SELECT to_regclass('public.profile_accounts') AS t"))
            .rows[0].t,
          null,
        );
      }
    },
  );
  await apply(migration);
  await check(
    "account data is physically separated from shared identity",
    async () => {
      assert.equal(
        (
          await db.query(
            "SELECT to_regclass('public.profile_accounts')::text AS t",
          )
        ).rows[0].t,
        "profile_accounts",
      );
      assert.deepEqual(
        (
          await db.query(
            "SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='profiles' ORDER BY column_name",
          )
        ).rows.map((x) => x.column_name),
        ["avatar_url", "bio", "full_name", "id"],
      );
    },
  );
  await check(
    "backfill preserves every account and display field",
    async () => {
      const after = (
        await db.query(
          "SELECT a.*,p.full_name,p.avatar_url,p.bio FROM public.profile_accounts a JOIN public.profiles p USING(id) ORDER BY id",
        )
      ).rows;
      assert.deepEqual(after, before);
    },
  );
  for (const user of [owner, agent, renter]) {
    await check(
      `participant ${user.slice(-1)} sees names but only own private account`,
      async () => {
        assert.equal(
          (await actor(user, "SELECT * FROM public.profiles")).length,
          3,
        );
        const accounts = await actor(
          user,
          "SELECT * FROM public.profile_accounts",
        );
        assert.equal(accounts.length, 1);
        assert.equal(accounts[0].id, user);
        assert.equal(
          (
            await actor(
              user,
              "SELECT p.id,a.email,a.phone_number FROM public.profiles p LEFT JOIN public.profile_accounts a USING(id) WHERE p.id<>$1",
              [user],
            )
          ).every((x) => x.email === null && x.phone_number === null),
          true,
        );
        assert.deepEqual(
          await actor(
            user,
            "SELECT * FROM public.profile_accounts WHERE id=$1",
            [outsider],
          ),
          [],
        );
      },
    );
    await check(
      `participant ${user.slice(-1)} cannot infer or change another account`,
      async () => {
        const other = user === owner ? renter : owner;
        assert.deepEqual(
          await actor(
            user,
            "SELECT id FROM public.profile_accounts WHERE email=$1 OR phone_number=$2",
            [`${other}@example.invalid`, `private-landlord-${other}`],
          ),
          [],
        );
        assert.deepEqual(
          await actor(
            user,
            "UPDATE public.profile_accounts SET phone_number='stolen' WHERE id=$1 RETURNING id",
            [other],
          ),
          [],
        );
        await assert.rejects(
          actor(
            user,
            "SELECT public.update_my_profile($1,'Stolen','Name','stolen','stolen')",
            [other],
          ),
          /permission|own profile/i,
        );
      },
    );
  }
  await check(
    "unrelated accounts cannot enumerate participant identities",
    async () => {
      assert.deepEqual(
        (await actor(outsider, "SELECT id FROM public.profiles")).map(
          (x) => x.id,
        ),
        [outsider],
      );
      assert.deepEqual(
        await actor(
          outsider,
          "SELECT * FROM public.profile_accounts WHERE id<>$1",
          [outsider],
        ),
        [],
      );
    },
  );
  await check(
    "a permissive account policy cannot bypass the restrictive owner fence",
    async () => {
      await db.exec(
        "CREATE POLICY test_broad_account_access ON public.profile_accounts FOR ALL TO authenticated USING(true) WITH CHECK(true)",
      );
      assert.deepEqual(
        (await actor(owner, "SELECT id FROM public.profile_accounts")).map(
          (row) => row.id,
        ),
        [owner],
      );
      assert.deepEqual(
        await actor(
          owner,
          "UPDATE public.profile_accounts SET phone_number='blocked' WHERE id=$1 RETURNING id",
          [renter],
        ),
        [],
      );
      await db.exec(
        "DROP POLICY test_broad_account_access ON public.profile_accounts",
      );
    },
  );
  await check(
    "anonymous clients have no account or profile privileges",
    async () => {
      for (const table of ["profiles", "profile_accounts"])
        await assert.rejects(
          actor(null, `SELECT * FROM public.${table}`),
          /permission denied/,
        );
      await assert.rejects(
        actor(null, "SELECT public.update_my_profile($1,'A','B',null,null)", [
          owner,
        ]),
        /permission denied/,
      );
    },
  );
  await check(
    "anonymous Auth identities, banned and deleted users fail owner checks",
    async () => {
      assert.deepEqual(
        await actor(
          owner,
          "SELECT * FROM public.profile_accounts",
          [],
          "authenticated",
          true,
        ),
        [],
      );
      for (const assignment of [
        "is_anonymous=true",
        "banned_until=now()+interval '1 hour'",
        "deleted_at=now()",
      ]) {
        await db.query(`UPDATE auth.users SET ${assignment} WHERE id=$1`, [
          outsider,
        ]);
        assert.deepEqual(
          await actor(outsider, "SELECT * FROM public.profile_accounts"),
          [],
        );
        assert.deepEqual(
          await actor(
            outsider,
            "UPDATE public.profile_accounts SET phone_number='blocked' RETURNING id",
          ),
          [],
        );
        await assert.rejects(
          actor(
            outsider,
            "SELECT public.update_my_profile($1,'A','B',null,null)",
            [outsider],
          ),
          /permission|own profile/i,
        );
        await db.query(
          "UPDATE auth.users SET is_anonymous=false,banned_until=null,deleted_at=null WHERE id=$1",
          [outsider],
        );
      }
    },
  );
  await check(
    "email, IDs and dates cannot be forged; clients cannot insert/delete account rows",
    async () => {
      for (const sql of [
        "UPDATE public.profile_accounts SET email='forged'",
        `UPDATE public.profile_accounts SET id='${id(1, 9)}'`,
        "UPDATE public.profile_accounts SET created_at=now()",
        "DELETE FROM public.profile_accounts",
        `INSERT INTO public.profile_accounts(id) VALUES('${id(1, 9)}')`,
      ])
        await assert.rejects(actor(owner, sql), /permission denied/);
      await assert.rejects(
        actor(
          owner,
          "UPDATE public.profiles SET full_name='forged' WHERE id=$1",
          [owner],
        ),
        /permission denied/,
      );
    },
  );
  await check(
    "atomic own-profile edit synchronizes display name and preserves signed terms",
    async () => {
      const result = await actor(
        owner,
        "SELECT public.update_my_profile($1,'Changed','Owner','new phone','New bio') AS id",
        [owner],
      );
      assert.equal(result[0].id, owner);
      assert.equal(
        (
          await actor(
            renter,
            "SELECT full_name,bio FROM public.profiles WHERE id=$1",
            [owner],
          )
        )[0].full_name,
        "Changed Owner",
      );
      assert.equal(
        (
          await actor(owner, "SELECT phone_number FROM public.profile_accounts")
        )[0].phone_number,
        "new phone",
      );
      assert.deepEqual(
        (
          await db.query(
            "SELECT contract_snapshot FROM public.leases WHERE id=$1",
            [lease],
          )
        ).rows[0],
        snapshot,
      );
      await actor(
        owner,
        "UPDATE public.profiles SET avatar_url='https://example.invalid/avatar.jpg' WHERE id=$1",
        [owner],
      );
    },
  );
  await check(
    "a failure in the display edit rolls back private account changes",
    async () => {
      await db.exec(
        "ALTER TABLE public.profiles ADD CONSTRAINT test_bio CHECK (bio IS DISTINCT FROM 'fail-test')",
      );
      await assert.rejects(
        actor(
          owner,
          "SELECT public.update_my_profile($1,'Rollback','Name','rollback phone','fail-test')",
          [owner],
        ),
        /test_bio/,
      );
      assert.equal(
        (
          await actor(owner, "SELECT phone_number FROM public.profile_accounts")
        )[0].phone_number,
        "new phone",
      );
      await db.exec("ALTER TABLE public.profiles DROP CONSTRAINT test_bio");
    },
  );
  await check(
    "new Auth signups provision both rows and Auth email changes sync privately",
    async () => {
      const fresh = id(1, 5);
      await db.query(
        'INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,\'fresh@example.invalid\',\'{"role":"agent","full_name":"Fresh Person"}\')',
        [fresh],
      );
      assert.equal(
        (
          await actor(
            fresh,
            "SELECT role,first_name,last_name FROM public.profile_accounts",
          )
        )[0].role,
        "agent",
      );
      await db.query(
        "UPDATE auth.users SET email='changed@example.invalid' WHERE id=$1",
        [fresh],
      );
      assert.equal(
        (await actor(fresh, "SELECT email FROM public.profile_accounts"))[0]
          .email,
        "changed@example.invalid",
      );
      await db.query("DELETE FROM auth.users WHERE id=$1", [fresh]);
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM public.profile_accounts WHERE id=$1",
            [fresh],
          )
        ).rows[0].n,
        0,
      );
      await assert.rejects(
        db.query("INSERT INTO auth.users(id) VALUES($1)", [fresh]),
        /reused|reserved|retired/i,
      );
    },
  );
  await check(
    "role-based listing and inquiry policies still work with returning rows",
    async () => {
      const posted = await actor(
        owner,
        "INSERT INTO public.properties(landlord_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn) VALUES($1,'New','Cabo','apartment',1,1,9000) RETURNING id",
        [owner],
      );
      assert.equal(posted.length, 1);
      assert.equal(
        (
          await actor(
            outsider,
            "INSERT INTO public.leads(property_id,renter_id) VALUES($1,$2) RETURNING id",
            [posted[0].id, outsider],
          )
        ).length,
        1,
      );
      await assert.rejects(
        actor(
          renter,
          "INSERT INTO public.properties(landlord_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn) VALUES($1,'No','Cabo','apartment',1,1,9000)",
          [renter],
        ),
        /row-level security/,
      );
      await actor(
        owner,
        "UPDATE public.profile_accounts SET role='agent' WHERE id=$1",
        [owner],
      );
    },
  );
  await check(
    "chat sender and dashboard joins retain display identity without contacts",
    async () => {
      await actor(
        renter,
        "INSERT INTO public.messages(lead_id,sender_id,content) VALUES($1,$2,'hello')",
        [lead, renter],
      );
      const rows = await actor(
        owner,
        "SELECT row_to_json(p) AS profile FROM public.messages m JOIN public.profiles p ON p.id=m.sender_id WHERE m.lead_id=$1",
        [lead],
      );
      assert.equal(rows[0].profile.full_name, "Renter Person");
      assert.equal("email" in rows[0].profile, false);
    },
  );
  await check(
    "lease/commission retention, owner-only cleanup and signing gates remain intact",
    async () => {
      await assert.rejects(
        db.query("DELETE FROM auth.users WHERE id=$1", [owner]),
        /lease|commission|retention/i,
      );
      assert.deepEqual(
        await actor(
          agent,
          "DELETE FROM public.properties WHERE id=$1 RETURNING id",
          [property],
        ),
        [],
      );
      assert.equal(
        (
          await db.query(
            "SELECT demo_enabled FROM lcr_private.lease_signing_settings",
          )
        ).rows[0].demo_enabled,
        false,
      );
      await assert.rejects(
        actor(owner, "SELECT * FROM public.claim_photo_cleanup(NULL,NULL)"),
        /permission denied/,
      );
    },
  );
  await check(
    "both parties can sign after the privacy split; contacts stay owner-only even on active leases",
    async () => {
      const renterVersion = id(5, 1),
        ownerVersion = id(5, 2);
      await db.exec(
        "UPDATE lcr_private.lease_signing_settings SET demo_enabled=true",
      );
      await db.query(
        "UPDATE public.leases SET status='sent_for_signature' WHERE id=$1",
        [lease],
      );
      await uploadPair(db, renter, lease, renterVersion);
      assert.equal(
        (await finalize(db, renter, lease, renterVersion)).rows[0].result
          .status,
        "signed",
      );
      await assert.rejects(
        finalize(db, agent, lease, ownerVersion),
        /authorized|sign/i,
      );
      await uploadPair(db, owner, lease, ownerVersion);
      assert.equal(
        (await finalize(db, owner, lease, ownerVersion)).rows[0].result.status,
        "active",
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM public.commissions WHERE lease_id=$1",
            [lease],
          )
        ).rows[0].n,
        1,
      );
      assert.deepEqual(
        await actor(
          owner,
          "SELECT email,phone_number FROM public.profile_accounts WHERE id=$1",
          [renter],
        ),
        [],
      );
      assert.deepEqual(
        await actor(
          renter,
          "SELECT email,phone_number FROM public.profile_accounts WHERE id=$1",
          [owner],
        ),
        [],
      );
      await db.exec(
        "UPDATE lcr_private.lease_signing_settings SET demo_enabled=false",
      );
    },
  );
  await check(
    "historical commissions still prevent deletion of their agent",
    async () => {
      await assert.rejects(
        db.query("DELETE FROM auth.users WHERE id=$1", [agent]),
        /lease|commission|retention/i,
      );
      assert.equal(
        (await actor(agent, "SELECT id FROM public.profile_accounts"))[0].id,
        agent,
      );
    },
  );
  await check(
    "account edit RPC cannot bypass RLS and repeat rollout is rejected",
    async () => {
      assert.equal(
        (
          await db.query(
            "SELECT prosecdef FROM pg_proc WHERE oid='public.update_my_profile(uuid,text,text,text,text)'::regprocedure",
          )
        ).rows[0].prosecdef,
        false,
      );
      await assert.rejects(
        apply(migration),
        /required before profile privacy rollout/,
      );
      assert.equal(
        (await actor(owner, "SELECT email FROM public.profile_accounts"))[0]
          .email,
        `${owner}@example.invalid`,
      );
    },
  );
  console.log(`Profile privacy checks passed: ${checks}`);
} finally {
  await db.close();
}
