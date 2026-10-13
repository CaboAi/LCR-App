import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const source = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const reconciliation = "supabase/demo/reconcile-app-schema.sql";
const signing =
  "supabase/migrations/20261012030000_two_party_lease_signing.sql";
const removal = "supabase/migrations/20261012040000_remove_payments.sql";
const ids = {
  renter: "16000000-0000-4000-8000-000000000001",
  owner: "16000000-0000-4000-8000-000000000002",
  agent: "16000000-0000-4000-8000-000000000003",
  outsider: "16000000-0000-4000-8000-000000000004",
  property: "46000000-0000-4000-8000-000000000001",
  lead: "36000000-0000-4000-8000-000000000001",
  lease: "26000000-0000-4000-8000-000000000001",
  version: "56000000-0000-4000-8000-000000000001",
  ownerVersion: "56000000-0000-4000-8000-000000000002",
};

export async function demoFoundation() {
  const db = new PGlite();
  await db.exec(source("supabase/tests/fixtures/demo-foundation.sql"));
  await db.exec(
    "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated",
  );
  for (const name of [
    "20261010000000_restrict_payment_client_writes.sql",
    "20261011000000_private_lease_downloads.sql",
    "20261011010000_immutable_lease_uploads.sql",
    "20261011021000_server_managed_lease_terms.sql",
    "20261011022000_preserve_property_agent_assignment.sql",
    "20261012010000_finalize_lease_signature.sql",
    "20261012020000_property_photo_authorization.sql",
  ])
    await db.exec(source(`supabase/migrations/${name}`));
  return db;
}
async function migration(db, path) {
  await db.exec("BEGIN");
  try {
    await db.exec(source(path));
    await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}
async function actor(db, id, sql, values = [], anonymous = false) {
  await db.exec("BEGIN");
  try {
    await db.query("SELECT set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({
        sub: id,
        role: id ? "authenticated" : "anon",
        is_anonymous: anonymous,
      }),
    ]);
    await db.exec(
      `SET LOCAL ROLE ${id ? "authenticated" : "anon"}; SET LOCAL storage.operation='object.upload'`,
    );
    const result = await db.query(sql, values);
    await db.exec("COMMIT");
    return result.rows;
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}
async function fingerprints(db) {
  return (
    await db.query(`SELECT 'policy' AS kind,schemaname||'.'||tablename||'.'||policyname AS name,
    row_to_json(p)::text AS definition FROM pg_policies p WHERE schemaname='storage' OR tablename='leases'
    UNION ALL SELECT 'function',n.nspname||'.'||p.proname,pg_get_functiondef(p.oid)
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='lcr_private'
    UNION ALL SELECT 'constraint',c.relname||'.'||k.conname,pg_get_constraintdef(k.oid)
      FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid WHERE c.oid IN ('public.properties'::regclass,'public.leases'::regclass)
    ORDER BY kind,name`)
  ).rows;
}
let checks = 0;
const check = async (name, fn) => {
  await fn();
  checks++;
  console.log(`PASS ${name}`);
};
const db = await demoFoundation();
try {
  await check(
    "observed foundation reproduces the merged migration's missing-profile dependency",
    async () => {
      await assert.rejects(migration(db, signing), /full_name/);
      assert.equal(
        (await db.query("SELECT count(*)::int AS n FROM public.leases")).rows[0]
          .n,
        0,
      );
    },
  );
  const before = await fingerprints(db);
  await check(
    "reconciliation restores app schema without changing existing security definitions",
    async () => {
      await migration(db, reconciliation);
      const after = await fingerprints(db);
      for (const row of before)
        assert.deepEqual(
          after.find((x) => x.kind === row.kind && x.name === row.name),
          row,
        );
      assert.equal(
        (
          await db.query(
            "SELECT demo_enabled FROM lcr_private.lease_signing_settings",
          )
        ).rows[0].demo_enabled,
        false,
      );
    },
  );
  await check(
    "reconciliation rejects a second run rather than guessing at an unknown schema",
    async () => {
      await assert.rejects(
        migration(db, reconciliation),
        /foundation|schema|empty/i,
      );
    },
  );
  await migration(db, signing);
  await migration(db, removal);
  await migration(
    db,
    "supabase/migrations/20261013183916_fix_insert_returning_visibility.sql",
  );
  await check(
    "merged migrations now remove collection schema and preserve the closed gate",
    async () => {
      assert.equal(
        (await db.query("SELECT to_regclass('public.payments') AS p")).rows[0]
          .p,
        null,
      );
      assert.equal(
        (
          await db.query(
            "SELECT demo_enabled FROM lcr_private.lease_signing_settings",
          )
        ).rows[0].demo_enabled,
        false,
      );
    },
  );
  for (const role of ["renter", "owner", "agent", "outsider"]) {
    await db.query(
      "INSERT INTO auth.users(id,email,raw_user_meta_data) VALUES($1,$2,$3)",
      [
        ids[role],
        `${role}@local.test`,
        {
          full_name: `Demo ${role}`,
          role:
            role === "owner"
              ? "landlord"
              : role === "outsider"
                ? "renter"
                : role,
        },
      ],
    );
  }
  await check(
    "signup trigger creates profiles using the selected persona and Auth-owned email",
    async () => {
      const profiles = (
        await db.query(
          "SELECT id,role,full_name,email FROM profiles ORDER BY id",
        )
      ).rows;
      assert.equal(profiles.length, 4);
      assert.equal(profiles.find((p) => p.id === ids.owner).role, "landlord");
      assert.equal(profiles.find((p) => p.id === ids.agent).role, "agent");
      assert.equal(
        profiles.find((p) => p.id === ids.renter).full_name,
        "Demo renter",
      );
    },
  );
  await check(
    "profile access denies strangers and anonymous sessions; identity columns stay protected",
    async () => {
      assert.equal(
        (await actor(db, ids.renter, "SELECT id FROM profiles")).length,
        1,
      );
      await assert.rejects(
        actor(db, null, "SELECT id FROM profiles"),
        /permission denied/,
      );
      assert.equal(
        (await actor(db, ids.renter, "SELECT id FROM profiles", [], true))
          .length,
        0,
      );
      for (const column of ["id", "email"])
        await assert.rejects(
          actor(db, ids.renter, `UPDATE profiles SET ${column}=${column}`),
          /permission denied/,
        );
      await actor(
        db,
        ids.renter,
        "UPDATE profiles SET role='agent' WHERE id=$1",
        [ids.renter],
      );
      assert.equal(
        (await db.query("SELECT role FROM profiles WHERE id=$1", [ids.renter]))
          .rows[0].role,
        "agent",
      );
      await actor(
        db,
        ids.renter,
        "UPDATE profiles SET role='renter' WHERE id=$1",
        [ids.renter],
      );
      assert.equal(
        (
          await actor(
            db,
            ids.outsider,
            "UPDATE profiles SET role='agent' WHERE id=$1 RETURNING id",
            [ids.renter],
          )
        ).length,
        0,
      );
      await actor(
        db,
        ids.renter,
        "UPDATE profiles SET first_name='Local',last_name='Renter' WHERE id=$1",
        [ids.renter],
      );
      assert.equal(
        (
          await db.query("SELECT full_name FROM profiles WHERE id=$1", [
            ids.renter,
          ])
        ).rows[0].full_name,
        "Local Renter",
      );
    },
  );
  await check(
    "Auth controls identity and blocked accounts cannot use private app access",
    async () => {
      await db.query(
        "UPDATE auth.users SET email='changed@local.test' WHERE id=$1",
        [ids.renter],
      );
      assert.equal(
        (
          await actor(
            db,
            ids.renter,
            "SELECT email FROM profiles WHERE id=$1",
            [ids.renter],
          )
        )[0].email,
        "changed@local.test",
      );
      await db.query(
        "UPDATE auth.users SET banned_until=now()+interval '1 day' WHERE id=$1",
        [ids.outsider],
      );
      assert.equal(
        (await actor(db, ids.outsider, "SELECT id FROM profiles")).length,
        0,
      );
      await db.query("UPDATE auth.users SET banned_until=NULL WHERE id=$1", [
        ids.outsider,
      ]);
      await db.query("UPDATE auth.users SET is_anonymous=true WHERE id=$1", [
        ids.outsider,
      ]);
      assert.equal(
        (await actor(db, ids.outsider, "SELECT id FROM profiles")).length,
        0,
      );
      await db.query("UPDATE auth.users SET is_anonymous=false WHERE id=$1", [
        ids.outsider,
      ]);
    },
  );
  const listing = [ids.property, ids.owner];
  await check(
    "owner can create a paused listing and return the new row",
    async () => {
      assert.deepEqual(
        await actor(
          db,
          ids.owner,
          "INSERT INTO properties(id,landlord_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn,status) VALUES($1,$2,'Demo Villa','Los Cabos','house',2,2,25000,'paused') RETURNING id",
          listing,
        ),
        [{ id: ids.property }],
      );
    },
  );
  await check(
    "listing writes reject renter creation, forged owners and client assignment changes",
    async () => {
      await assert.rejects(
        actor(
          db,
          ids.renter,
          "INSERT INTO properties(landlord_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn) VALUES($1,'X','Y','house',1,1,10)",
          [ids.renter],
        ),
        /row-level security/,
      );
      await assert.rejects(
        actor(
          db,
          ids.agent,
          "INSERT INTO properties(landlord_id,agent_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn) VALUES($1,$2,'X','Y','house',1,1,10)",
          [ids.owner, ids.agent],
        ),
        /row-level security/,
      );
      await assert.rejects(
        actor(db, ids.owner, "UPDATE properties SET agent_id=$1 WHERE id=$2", [
          ids.agent,
          ids.property,
        ]),
        /permission denied|trusted server/,
      );
      await db.query("UPDATE properties SET agent_id=$1 WHERE id=$2", [
        ids.agent,
        ids.property,
      ]);
    },
  );
  await check(
    "paused listings are private, active listings browse publicly, assigned agent can edit",
    async () => {
      assert.equal(
        (await actor(db, null, "SELECT id FROM properties")).length,
        0,
      );
      assert.equal(
        (await actor(db, ids.renter, "SELECT id FROM properties")).length,
        0,
      );
      assert.equal(
        (await actor(db, ids.agent, "SELECT id FROM properties")).length,
        1,
      );
      await actor(
        db,
        ids.agent,
        "UPDATE properties SET status='active',description='Available' WHERE id=$1",
        [ids.property],
      );
      assert.equal(
        (await actor(db, null, "SELECT id FROM properties")).length,
        1,
      );
      assert.equal(
        (
          await actor(
            db,
            ids.outsider,
            "UPDATE properties SET address='Forged' WHERE id=$1 RETURNING id",
            [ids.property],
          )
        ).length,
        0,
      );
    },
  );
  await check(
    "renter can create an inquiry and return the new row",
    async () => {
      assert.deepEqual(
        await actor(
          db,
          ids.renter,
          "INSERT INTO leads(id,property_id,renter_id,message) VALUES($1,$2,$3,'Interested') RETURNING id",
          [ids.lead, ids.property, ids.renter],
        ),
        [{ id: ids.lead }],
      );
    },
  );
  await check(
    "inquiry participants see profiles/leads without recursive RLS; outsiders cannot alter identities",
    async () => {
      for (const role of ["renter", "owner", "agent"])
        assert.equal(
          (await actor(db, ids[role], "SELECT id FROM leads")).length,
          1,
        );
      assert.equal(
        (await actor(db, ids.outsider, "SELECT id FROM leads")).length,
        0,
      );
      assert.equal(
        (
          await actor(db, ids.owner, "SELECT id FROM profiles WHERE id=$1", [
            ids.renter,
          ])
        ).length,
        1,
      );
      await assert.rejects(
        actor(db, ids.owner, "UPDATE leads SET renter_id=$1", [ids.outsider]),
        /permission denied/,
      );
      await assert.rejects(
        actor(
          db,
          ids.outsider,
          "INSERT INTO leads(property_id,renter_id) VALUES($1,$2)",
          [ids.property, ids.renter],
        ),
        /row-level security/,
      );
      assert.equal(
        (
          await actor(
            db,
            ids.renter,
            "UPDATE leads SET status='Lease Sent' RETURNING id",
          )
        ).length,
        0,
      );
      await actor(
        db,
        ids.owner,
        "UPDATE leads SET status='Lease Sent' WHERE id=$1",
        [ids.lead],
      );
    },
  );
  await check(
    "canonical notifications are recipient-only with read-state-only client updates",
    async () => {
      const notes = await actor(
        db,
        ids.renter,
        "SELECT id,type FROM notifications",
      );
      assert(notes.some((n) => n.type === "lease_sent"));
      await actor(db, ids.renter, "UPDATE notifications SET is_read=true");
      await assert.rejects(
        actor(db, ids.renter, "UPDATE notifications SET user_id=$1", [
          ids.outsider,
        ]),
        /permission denied/,
      );
      await assert.rejects(
        actor(
          db,
          ids.renter,
          "INSERT INTO notifications(user_id,type) VALUES($1,'lease_sent')",
          [ids.renter],
        ),
        /permission denied/,
      );
      assert.equal(
        (await actor(db, ids.outsider, "SELECT id FROM notifications")).length,
        0,
      );
    },
  );
  await check(
    "chat allows participants, denies spoofed senders and outsiders",
    async () => {
      await actor(
        db,
        ids.renter,
        "INSERT INTO messages(lead_id,sender_id,content) VALUES($1,$2,'Hello')",
        [ids.lead, ids.renter],
      );
      assert.equal(
        (await actor(db, ids.agent, "SELECT content FROM messages")).length,
        1,
      );
      assert.equal(
        (await actor(db, ids.outsider, "SELECT content FROM messages")).length,
        0,
      );
      await assert.rejects(
        actor(
          db,
          ids.outsider,
          "INSERT INTO messages(lead_id,sender_id,content) VALUES($1,$2,'Spam')",
          [ids.lead, ids.outsider],
        ),
        /row-level security/,
      );
      await assert.rejects(
        actor(
          db,
          ids.owner,
          "INSERT INTO messages(lead_id,sender_id,content) VALUES($1,$2,'Spoof')",
          [ids.lead, ids.renter],
        ),
        /row-level security/,
      );
    },
  );
  await check("saved properties belong only to the saving user", async () => {
    await actor(
      db,
      ids.renter,
      "INSERT INTO saved_properties(user_id,property_id) VALUES($1,$2)",
      [ids.renter, ids.property],
    );
    assert.equal(
      (await actor(db, ids.renter, "SELECT id FROM saved_properties")).length,
      1,
    );
    assert.equal(
      (await actor(db, ids.outsider, "SELECT id FROM saved_properties")).length,
      0,
    );
    await assert.rejects(
      actor(
        db,
        ids.outsider,
        "INSERT INTO saved_properties(user_id,property_id) VALUES($1,$2)",
        [ids.renter, ids.property],
      ),
      /row-level security/,
    );
    await actor(db, ids.renter, "DELETE FROM saved_properties");
  });
  await db.query(
    "INSERT INTO leases(id,property_id,renter_id,monthly_rent,start_date,end_date,status) VALUES($1,$2,$3,25000,'2026-10-12','2027-10-12','sent_for_signature')",
    [ids.lease, ids.property, ids.renter],
  );
  await check(
    "lease reads are participant-only and direct lifecycle writes remain closed",
    async () => {
      for (const role of ["renter", "owner", "agent"])
        assert.equal(
          (await actor(db, ids[role], "SELECT id FROM leases")).length,
          1,
        );
      assert.equal(
        (await actor(db, ids.outsider, "SELECT id FROM leases")).length,
        0,
      );
      for (const role of ["renter", "owner", "agent"])
        await assert.rejects(
          actor(db, ids[role], "UPDATE leases SET status='active'"),
          /permission denied/,
        );
      await assert.rejects(
        actor(
          db,
          ids.renter,
          "SELECT public.finalize_lease_signature($1,$2,'lcr-demo-signature-v1','en',true)",
          [ids.lease, ids.version],
        ),
        /disabled/,
      );
    },
  );
  await check(
    "photo and avatar permissions do not reopen lease storage or other owners' files",
    async () => {
      const insert =
        'INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES($1,$2,$3,\'{"mimetype":"image/jpeg","size":100}\')';
      await actor(db, ids.agent, insert, [
        "property-photos",
        `${ids.owner}/${ids.property}/sample.jpg`,
        ids.agent,
      ]);
      await assert.rejects(
        actor(db, ids.outsider, insert, [
          "property-photos",
          `${ids.owner}/${ids.property}/evil.jpg`,
          ids.outsider,
        ]),
        /row-level security/,
      );
      await actor(db, ids.renter, insert, [
        "avatars",
        `${ids.renter}/avatar.jpg`,
        ids.renter,
      ]);
      await actor(
        db,
        ids.renter,
        "INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('avatars',$1,$2,'{\"size\":200}') ON CONFLICT(bucket_id,name) DO UPDATE SET metadata=excluded.metadata",
        [`${ids.renter}/avatar.jpg`, ids.renter],
      );
      assert.equal(
        (
          await db.query(
            "SELECT metadata FROM storage.objects WHERE bucket_id='avatars'",
          )
        ).rows[0].metadata.size,
        200,
      );
      await assert.rejects(
        actor(db, ids.outsider, insert, [
          "avatars",
          `${ids.renter}/avatar.jpg`,
          ids.outsider,
        ]),
        /row-level security/,
      );
      await assert.rejects(
        actor(db, ids.outsider, insert, [
          "leases",
          `${ids.lease}/versions/${ids.version}/signature.png`,
          ids.outsider,
        ]),
        /row-level security/,
      );
      assert.equal(
        (await db.query("SELECT public FROM storage.buckets WHERE id='leases'"))
          .rows[0].public,
        false,
      );
    },
  );
  await check(
    "real signing RPC still produces two-party activation and external-only commission record",
    async () => {
      await db.exec(
        "UPDATE lcr_private.lease_signing_settings SET demo_enabled=true",
      );
      for (const [role, version] of [
        ["renter", ids.version],
        ["owner", ids.ownerVersion],
      ]) {
        for (const [name, mime] of [
          ["signature.png", "image/png"],
          ["lease-signed.pdf", "application/pdf"],
        ]) {
          await actor(
            db,
            ids[role],
            "INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('leases',$1,$2,$3)",
            [
              `${ids.lease}/versions/${version}/${name}`,
              ids[role],
              { size: 100, mimetype: mime },
            ],
          );
        }
        const result = await actor(
          db,
          ids[role],
          "SELECT public.finalize_lease_signature($1,$2,'lcr-demo-signature-v1','en',true) AS result",
          [ids.lease, version],
        );
        assert.equal(
          result[0].result.status,
          role === "renter" ? "signed" : "active",
        );
        if (role === "renter")
          await assert.rejects(
            actor(
              db,
              ids.agent,
              "SELECT public.finalize_lease_signature($1,$2,'lcr-demo-signature-v1','en',true)",
              [ids.lease, ids.ownerVersion],
            ),
            /landlord/,
          );
      }
      assert.equal(
        (await actor(db, ids.agent, "SELECT status FROM commissions"))[0]
          .status,
        "pending",
      );
      assert.equal(
        (await actor(db, ids.outsider, "SELECT id FROM commissions")).length,
        0,
      );
      await assert.rejects(
        actor(db, ids.agent, "UPDATE commissions SET status='paid'"),
        /permission denied/,
      );
      await db.exec(
        "UPDATE lcr_private.lease_signing_settings SET demo_enabled=false",
      );
    },
  );
  await check(
    "reviews require completed participation and support the app's property-only review payload",
    async () => {
      const sql =
        "INSERT INTO ratings(property_id,rater_id,category,rating) VALUES($1,$2,'property',5)";
      await assert.rejects(
        actor(db, ids.renter, sql, [ids.property, ids.renter]),
        /row-level security/,
      );
      await db.query("UPDATE leases SET status='completed' WHERE id=$1", [
        ids.lease,
      ]);
      await actor(db, ids.renter, sql, [ids.property, ids.renter]);
      await assert.rejects(
        actor(db, ids.outsider, sql, [ids.property, ids.outsider]),
        /row-level security/,
      );
      assert.equal(
        (
          await actor(
            db,
            null,
            "SELECT id FROM ratings WHERE category='property'",
          )
        ).length,
        1,
      );
    },
  );
  await check(
    "a renter retains listing and chat context after activation pauses public advertising",
    async () => {
      assert.equal(
        (await actor(db, null, "SELECT id FROM properties")).length,
        0,
      );
      assert.equal(
        (await actor(db, ids.outsider, "SELECT id FROM properties")).length,
        0,
      );
      assert.equal(
        (
          await actor(
            db,
            ids.renter,
            "SELECT l.id,p.address FROM leases l JOIN properties p ON p.id=l.property_id",
          )
        )[0].address,
        "Demo Villa",
      );
      assert.equal(
        (
          await actor(
            db,
            ids.renter,
            "SELECT l.id FROM leads l JOIN properties p ON p.id=l.property_id",
          )
        ).length,
        1,
      );
    },
  );
  await check(
    "reconciliation refuses a populated foundation before altering anything",
    async () => {
      const other = await demoFoundation();
      try {
        await other.query("INSERT INTO auth.users(id) VALUES($1)", [
          ids.renter,
        ]);
        await other.query("INSERT INTO profiles(id) VALUES($1)", [ids.renter]);
        await assert.rejects(migration(other, reconciliation), /empty/);
        assert.equal(
          (await other.query("SELECT to_regclass('public.leads') AS t")).rows[0]
            .t,
          null,
        );
      } finally {
        await other.close();
      }
    },
  );
  await check(
    "preflight rejects missing RLS, an open gate, unexpected columns and permissive policies",
    async () => {
      for (const sql of [
        "ALTER TABLE public.profiles DISABLE ROW LEVEL SECURITY",
        "UPDATE lcr_private.lease_signing_settings SET demo_enabled=true",
        "ALTER TABLE public.profiles ADD COLUMN unexpected text",
        "CREATE POLICY unexpected_public_profiles ON public.profiles FOR SELECT USING(true)",
      ]) {
        const other = await demoFoundation();
        try {
          await other.exec(sql);
          await assert.rejects(
            migration(other, reconciliation),
            /foundation|gate|schema/i,
          );
          assert.equal(
            (await other.query("SELECT to_regclass('public.leads') AS t"))
              .rows[0].t,
            null,
          );
        } finally {
          await other.close();
        }
      }
    },
  );
  await check(
    "Realtime publication contains only the required new subscription tables",
    async () => {
      assert.deepEqual(
        (
          await db.query(
            "SELECT tablename FROM pg_publication_tables WHERE pubname='supabase_realtime' ORDER BY tablename",
          )
        ).rows.map((x) => x.tablename),
        ["leads", "messages", "notifications"],
      );
    },
  );
  console.log(
    `${checks} demo reconciliation checks passed (local PostgreSQL; no hosted writes)`,
  );
} finally {
  await db.close();
}
