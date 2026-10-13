import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export const ids = {
  renter: "10000000-0000-4000-8000-000000000001",
  owner: "10000000-0000-4000-8000-000000000002",
  agent: "10000000-0000-4000-8000-000000000003",
  outsider: "10000000-0000-4000-8000-000000000004",
  property: "20000000-0000-4000-8000-000000000001",
};
const sql = (file) =>
  readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
export async function localDatabase() {
  const db = new PGlite();
  await db.exec(sql("supabase/tests/fixtures/local-lifecycle.sql"));
  await db.exec(
    sql("supabase/migrations/20261011010000_immutable_lease_uploads.sql"),
  );
  await db.exec(
    sql("supabase/migrations/20261012010000_finalize_lease_signature.sql"),
  );
  await db.exec(
    sql("supabase/migrations/20261012030000_two_party_lease_signing.sql"),
  );
  for (const [role, id] of Object.entries(ids).slice(0, 4)) {
    await db.query("INSERT INTO auth.users(id) VALUES ($1)", [id]);
    await db.query(
      "INSERT INTO public.profiles(id,role,full_name) VALUES ($1,$2,$2)",
      [id, role],
    );
  }
  await db.query(
    "INSERT INTO properties(id,landlord_id,agent_id,address,city,monthly_rent_mxn) VALUES($1,$2,$3,'Local Villa','Los Cabos',25000)",
    [ids.property, ids.owner, ids.agent],
  );
  await db.exec(
    "UPDATE lcr_private.lease_signing_settings SET demo_enabled=true",
  );
  return db;
}
export async function asActor(db, actor, query, values = []) {
  await db.exec("BEGIN");
  try {
    await db.query("SELECT set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({
        sub: actor,
        role: "authenticated",
        is_anonymous: false,
      }),
    ]);
    await db.exec(
      "SET LOCAL ROLE authenticated; SET LOCAL storage.operation='object.upload'",
    );
    const result = await db.query(query, values);
    await db.exec("COMMIT");
    return result;
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}
export const finalize = (db, actor, lease, version, language = "en") =>
  asActor(
    db,
    actor,
    "SELECT public.finalize_lease_signature($1,$2,'lcr-demo-signature-v1',$3,true) AS result",
    [lease, version, language],
  );
export async function uploadPair(db, actor, lease, version) {
  for (const [file, mime] of [
    ["signature.png", "image/png"],
    ["lease-signed.pdf", "application/pdf"],
  ]) {
    await asActor(
      db,
      actor,
      "INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('leases',$1,$2,$3)",
      [
        `${lease}/versions/${version}/${file}`,
        actor,
        { size: 100, mimetype: mime },
      ],
    );
  }
}
export async function runLifecycleTests() {
  const db = await localDatabase();
  let checks = 0;
  async function check(name, fn) {
    await fn();
    checks++;
    console.log(`PASS ${name}`);
  }
  const denied = (call, code) =>
    assert.rejects(call, (error) => error.code === code);
  for (const [index, language] of ["en", "es"].entries()) {
    const lease = `30000000-0000-4000-8000-00000000000${index + 1}`;
    const renterVersion = `40000000-0000-4000-8000-00000000000${index + 1}`;
    const ownerVersion = `50000000-0000-4000-8000-00000000000${index + 1}`;
    await db.query(
      "INSERT INTO leases(id,property_id,renter_id,status,monthly_rent,start_date,end_date) VALUES($1,$2,$3,'sent_for_signature',25000,'2026-10-12','2027-10-12')",
      [lease, ids.property, ids.renter],
    );
    await check(`${language}: owner cannot sign before renter`, () =>
      denied(
        () => finalize(db, ids.owner, lease, ownerVersion, language),
        "PT409",
      ),
    );
    await check(`${language}: renter cannot finalize missing objects`, () =>
      denied(
        () => finalize(db, ids.renter, lease, renterVersion, language),
        "PT409",
      ),
    );
    await uploadPair(db, ids.renter, lease, renterVersion);
    await check(
      `${language}: first signature leaves signed, never active`,
      async () => {
        const { rows } = await finalize(
          db,
          ids.renter,
          lease,
          renterVersion,
          language,
        );
        assert.equal(rows[0].result.status, "signed");
        assert.equal(
          (
            await db.query(
              "SELECT landlord_signed_at FROM leases WHERE id=$1",
              [lease],
            )
          ).rows[0].landlord_signed_at,
          null,
        );
      },
    );
    await check(`${language}: agent cannot countersign`, () =>
      denied(
        () => finalize(db, ids.agent, lease, ownerVersion, language),
        "42501",
      ),
    );
    await check(`${language}: outsider cannot countersign`, () =>
      denied(
        () => finalize(db, ids.outsider, lease, ownerVersion, language),
        "42501",
      ),
    );
    await check(`${language}: agent cannot upload signature objects`, () =>
      denied(() => uploadPair(db, ids.agent, lease, ownerVersion), "42501"),
    );
    await check(
      `${language}: landlord cannot reuse renter-owned evidence`,
      () =>
        denied(
          () => finalize(db, ids.owner, lease, renterVersion, language),
          "PT409",
        ),
    );
    await uploadPair(db, ids.owner, lease, ownerVersion);
    await check(`${language}: signatures cannot mix contract languages`, () =>
      denied(
        () =>
          finalize(
            db,
            ids.owner,
            lease,
            ownerVersion,
            language === "en" ? "es" : "en",
          ),
        "PT409",
      ),
    );
    await check(
      `${language}: second signature atomically activates and pauses listing`,
      async () => {
        const { rows } = await finalize(
          db,
          ids.owner,
          lease,
          ownerVersion,
          language,
        );
        assert.equal(rows[0].result.status, "active");
        const row = (
          await db.query("SELECT * FROM leases WHERE id=$1", [lease])
        ).rows[0];
        assert.equal(row.signed_by, ids.renter);
        assert.equal(row.landlord_signed_by, ids.owner);
        assert.ok(row.signed_at && row.landlord_signed_at);
        assert.equal(
          row.document_url,
          `${lease}/versions/${ownerVersion}/lease-signed.pdf`,
        );
        assert.equal(
          (await db.query("SELECT status FROM properties")).rows[0].status,
          "paused",
        );
      },
    );
    await check(
      `${language}: retries preserve first and second signature evidence`,
      async () => {
        const before = (
          await db.query("SELECT * FROM leases WHERE id=$1", [lease])
        ).rows;
        await finalize(db, ids.owner, lease, ownerVersion, language);
        await finalize(db, ids.renter, lease, renterVersion, language);
        assert.deepEqual(
          (await db.query("SELECT * FROM leases WHERE id=$1", [lease])).rows,
          before,
        );
      },
    );
    await check(
      `${language}: activation and retries record one expected commission without settling it`,
      async () => {
        const { rows } = await db.query(
          "SELECT agent_id,amount_mxn,status,paid_at FROM commissions WHERE lease_id=$1",
          [lease],
        );
        assert.deepEqual(rows, [
          {
            agent_id: ids.agent,
            amount_mxn: "2500.0",
            status: "pending",
            paid_at: null,
          },
        ]);
      },
    );
    await check(
      `${language}: contract snapshot survives listing and profile edits`,
      async () => {
        const before = (
          await db.query("SELECT contract_snapshot FROM leases WHERE id=$1", [
            lease,
          ])
        ).rows;
        await db.exec(
          "UPDATE properties SET address='Edited address'; UPDATE profiles SET full_name='Edited name'",
        );
        assert.deepEqual(
          (
            await db.query("SELECT contract_snapshot FROM leases WHERE id=$1", [
              lease,
            ])
          ).rows,
          before,
        );
      },
    );
    await check(`${language}: clients cannot write lease status directly`, () =>
      denied(
        () =>
          asActor(
            db,
            ids.agent,
            "UPDATE leases SET status='active' WHERE id=$1",
            [lease],
          ),
        "42501",
      ),
    );
    await check(
      `${language}: documents cannot be overwritten after signing`,
      async () => {
        assert.equal(
          (
            await asActor(
              db,
              ids.owner,
              "UPDATE storage.objects SET metadata='{}' WHERE bucket_id='leases' RETURNING id",
            )
          ).rows.length,
          0,
        );
      },
    );
  }
  await check("disabled signing gate remains closed", async () => {
    await db.exec(
      "UPDATE lcr_private.lease_signing_settings SET demo_enabled=false",
    );
    await denied(
      () =>
        finalize(
          db,
          ids.renter,
          "30000000-0000-4000-8000-000000000001",
          "40000000-0000-4000-8000-000000000001",
        ),
      "PT503",
    );
  });
  await check(
    "drop migration removes collection schema and events, preserves rent and commissions",
    async () => {
      await db.exec(
        "INSERT INTO payments VALUES(gen_random_uuid(),'30000000-0000-4000-8000-000000000001'); INSERT INTO notifications(type) VALUES('deposit_confirmed'),('deposit_received'),('new_lead'); INSERT INTO leads(status) VALUES('Deposit Paid'); INSERT INTO commissions(amount_mxn) VALUES(2500)",
      );
      await db.exec(
        sql("supabase/migrations/20261012040000_remove_payments.sql"),
      );
      assert.equal(
        (await db.query("SELECT to_regclass('public.payments') AS table"))
          .rows[0].table,
        null,
      );
      assert.equal(
        (
          await db.query(
            "SELECT column_name FROM information_schema.columns WHERE table_name='leases' AND column_name='deposit_amount'",
          )
        ).rows.length,
        0,
      );
      assert.equal(
        (await db.query("SELECT monthly_rent FROM leases LIMIT 1")).rows[0]
          .monthly_rent,
        "25000",
      );
      const records = (await db.query("SELECT amount_mxn FROM commissions"))
        .rows;
      assert.equal(records.length, 3);
      assert.ok(records.every((row) => Number(row.amount_mxn) === 2500));
      assert.deepEqual(
        (await db.query("SELECT type FROM notifications")).rows,
        [{ type: "new_lead" }],
      );
      assert.deepEqual((await db.query("SELECT status FROM leads")).rows, [
        { status: "Lease Sent" },
      ]);
    },
  );
  await db.close();
  await check(
    "rollout refuses existing signed documents before changing their schema",
    async () => {
      const legacy = new PGlite();
      await legacy.exec(sql("supabase/tests/fixtures/local-lifecycle.sql"));
      await legacy.exec(
        sql("supabase/migrations/20261012010000_finalize_lease_signature.sql"),
      );
      await legacy.exec(
        "INSERT INTO leases(id,status) VALUES(gen_random_uuid(),'signed')",
      );
      await assert.rejects(
        () =>
          legacy.exec(
            sql(
              "supabase/migrations/20261012030000_two_party_lease_signing.sql",
            ),
          ),
        /Review and reissue/,
      );
      assert.equal(
        (
          await legacy.query(
            "SELECT column_name FROM information_schema.columns WHERE table_name='leases' AND column_name='landlord_signed_at'",
          )
        ).rows.length,
        0,
      );
      await legacy.close();
    },
  );
  console.log(`${checks} local PostgreSQL lifecycle checks passed`);
}
if (process.argv[1]?.endsWith("test-lease-lifecycle.mjs"))
  await runLifecycleTests();
