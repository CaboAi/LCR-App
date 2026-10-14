import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const source = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const path = readdirSync(
  new URL("../supabase/migrations/", import.meta.url),
).find((name) => name.endsWith("_trusted_photo_cleanup.sql"));
const db = new PGlite();
let checks = 0;
async function check(name, fn) {
  await fn();
  checks++;
  console.log(`PASS ${name}`);
}
const id = (kind, n) =>
  `${kind}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const owner = id(1, 1),
  agent = id(1, 2),
  renter = id(1, 3),
  outsider = id(1, 4);
const property = id(4, 1),
  otherProperty = id(4, 2),
  lease = id(2, 1);
async function asRole(role, sql, values = [], actor = owner) {
  await db.exec("BEGIN");
  try {
    await db.query("SELECT set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: actor, role, is_anonymous: false }),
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
async function count(table) {
  return (await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n;
}
async function createProperty(n, landlord = owner, assigned = agent) {
  const propertyId = id(4, n);
  await db.query(
    "INSERT INTO public.properties(id,landlord_id,agent_id,address,city,property_type,bedrooms,bathrooms,monthly_rent_mxn) VALUES($1,$2,$3,'Test only','Cabo','apartment',1,1,15000)",
    [propertyId, landlord, assigned],
  );
  return propertyId;
}
async function claim(propertyId = null, ownerId = null) {
  return (
    await asRole(
      "service_role",
      "SELECT * FROM public.claim_photo_cleanup($1,$2)",
      [propertyId, ownerId],
    )
  )[0];
}
try {
  await db.exec(source("supabase/tests/fixtures/demo-foundation.sql"));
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
  await db.exec(source("supabase/demo/reconcile-app-schema.sql"));
  for (const name of [
    "20261012030000_two_party_lease_signing.sql",
    "20261012040000_remove_payments.sql",
    "20261013183916_fix_insert_returning_visibility.sql",
  ])
    await db.exec(source(`supabase/migrations/${name}`));
  // Reproduce the unsafe historical webhook without requiring provider networking.
  await db.exec(
    "CREATE FUNCTION public.on_property_deleted_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'unsafe historical webhook invoked'; END $$; CREATE TRIGGER on_property_deleted_trigger AFTER DELETE ON public.properties FOR EACH ROW EXECUTE FUNCTION public.on_property_deleted_cleanup()",
  );
  await check(
    "cleanup rollout rejects an open signing gate before changing schema",
    async () => {
      await db.exec(
        "BEGIN; UPDATE lcr_private.lease_signing_settings SET demo_enabled=true",
      );
      await assert.rejects(
        db.exec(source(`supabase/migrations/${path}`)),
        /Close the signing gate/,
      );
      await db.exec("ROLLBACK");
      assert.equal(
        (
          await db.query(
            "SELECT to_regclass('lcr_private.photo_cleanup_jobs') AS t",
          )
        ).rows[0].t,
        null,
      );
    },
  );
  await check(
    "cleanup rollout refuses missing parent-deletion protections",
    async () => {
      await db.exec(
        "BEGIN; ALTER TABLE public.leases DROP CONSTRAINT leases_property_id_fkey, ADD CONSTRAINT leases_property_id_fkey FOREIGN KEY(property_id) REFERENCES public.properties(id) ON DELETE CASCADE",
      );
      await assert.rejects(
        db.exec(source(`supabase/migrations/${path}`)),
        /parent-deletion guards/,
      );
      await db.exec("ROLLBACK");
    },
  );
  await db.exec(source(`supabase/migrations/${path}`));
  await check(
    "migration replaces the request-header webhook with a durable private queue",
    async () => {
      assert.ok(
        (
          await db.query(
            "SELECT to_regclass('lcr_private.photo_cleanup_jobs') AS table_name",
          )
        ).rows[0].table_name,
      );
      assert.equal(
        (
          await db.query(
            "SELECT to_regprocedure('public.on_property_deleted_cleanup()') AS old_function",
          )
        ).rows[0].old_function,
        null,
      );
    },
  );
  for (const userId of [owner, agent, renter, outsider])
    await db.query("INSERT INTO auth.users(id,email) VALUES($1,$2)", [
      userId,
      `${userId}@example.invalid`,
    ]);
  await createProperty(1);
  await createProperty(2, outsider, null);
  await db.query(
    "INSERT INTO storage.objects(bucket_id,name) VALUES('property-photos',$1),('property-photos',$2)",
    [`${owner}/${property}/one.png`, `${outsider}/${otherProperty}/other.png`],
  );
  for (const role of ["anon", "authenticated"])
    await check(
      `${role} cannot forge/read jobs or invoke worker RPCs`,
      async () => {
        await assert.rejects(
          asRole(role, "SELECT * FROM lcr_private.photo_cleanup_jobs"),
          /permission denied/,
        );
        await assert.rejects(
          asRole(
            role,
            "INSERT INTO lcr_private.photo_cleanup_jobs(owner_id,property_id,bucket,prefix) VALUES($1,$2,'property-photos',$3)",
            [owner, property, `${owner}/${property}/`],
          ),
          /permission denied/,
        );
        await assert.rejects(
          asRole(role, "SELECT * FROM public.claim_photo_cleanup(NULL,NULL)"),
          /permission denied/,
        );
        await assert.rejects(
          asRole(role, "SELECT public.account_deletion_allowed($1)", [owner]),
          /permission denied/,
        );
      },
    );
  await check(
    "unauthorized and zero-row deletes never enqueue a job",
    async () => {
      await asRole(
        "authenticated",
        "DELETE FROM public.properties WHERE id=$1",
        [property],
        outsider,
      );
      assert.equal(await count("lcr_private.photo_cleanup_jobs"), 0);
      assert.equal(await count("public.properties"), 2);
    },
  );
  await check(
    "rolled-back listing deletion leaves photos and queue unchanged",
    async () => {
      await db.exec("BEGIN");
      await db.query("DELETE FROM public.properties WHERE id=$1", [property]);
      await db.exec("ROLLBACK");
      assert.equal(await count("lcr_private.photo_cleanup_jobs"), 0);
      assert.equal(await count("storage.objects"), 2);
    },
  );
  await check(
    "broad listing delete policy cannot authorize an outsider or assigned agent",
    async () => {
      await db.exec(
        "CREATE POLICY test_broad_property_delete ON public.properties FOR DELETE TO PUBLIC USING(true)",
      );
      for (const actor of [outsider, agent])
        await asRole(
          "authenticated",
          "DELETE FROM public.properties WHERE id=$1",
          [property],
          actor,
        );
      assert.equal(await count("public.properties"), 2);
      assert.equal(await count("lcr_private.photo_cleanup_jobs"), 0);
      await db.exec(
        "DROP POLICY test_broad_property_delete ON public.properties",
      );
    },
  );
  await check(
    "owner's committed deletion enqueues only its canonical folder without request headers",
    async () => {
      await asRole(
        "authenticated",
        "DELETE FROM public.properties WHERE id=$1",
        [property],
      );
      assert.deepEqual(
        (
          await db.query(
            "SELECT owner_id,property_id,bucket,prefix,state FROM lcr_private.photo_cleanup_jobs",
          )
        ).rows,
        [
          {
            owner_id: owner,
            property_id: property,
            bucket: "property-photos",
            prefix: `${owner}/${property}/`,
            state: "pending",
          },
        ],
      );
      assert.equal(await count("storage.objects"), 2);
    },
  );
  await check(
    "deleted property IDs cannot be recreated while stale cleanup could run",
    async () => {
      await assert.rejects(createProperty(1), /retired|deleted/i);
    },
  );
  await check(
    "broad client grants and permissive policies cannot reopen private cleanup state",
    async () => {
      await db.exec(
        "GRANT ALL ON lcr_private.photo_cleanup_jobs TO authenticated; CREATE POLICY test_broad_cleanup ON lcr_private.photo_cleanup_jobs FOR ALL TO PUBLIC USING(true) WITH CHECK(true)",
      );
      assert.deepEqual(
        await asRole(
          "authenticated",
          "SELECT * FROM lcr_private.photo_cleanup_jobs",
        ),
        [],
      );
      await assert.rejects(
        asRole(
          "authenticated",
          "INSERT INTO lcr_private.photo_cleanup_jobs(owner_id,bucket,prefix) VALUES($1,'avatars',$2)",
          [owner, `${owner}/`],
        ),
        /row-level security/,
      );
      await db.exec(
        "DROP POLICY test_broad_cleanup ON lcr_private.photo_cleanup_jobs; REVOKE ALL ON lcr_private.photo_cleanup_jobs FROM authenticated",
      );
    },
  );
  await check(
    "verified outsider cannot claim another owner's job",
    async () => {
      assert.equal(await claim(property, outsider), undefined);
    },
  );
  let job;
  await check(
    "owner can claim the committed job once; a second claimant gets none",
    async () => {
      job = await claim(property, owner);
      assert.ok(job.claim_token);
      assert.equal(await claim(property, owner), undefined);
    },
  );
  await check(
    "worker enumerates only exact job-prefix objects; stale tokens cannot read or complete",
    async () => {
      assert.deepEqual(
        await asRole(
          "service_role",
          "SELECT * FROM public.photo_cleanup_paths($1,$2)",
          [job.id, job.claim_token],
        ),
        [{ path: `${owner}/${property}/one.png` }],
      );
      await assert.rejects(
        asRole(
          "service_role",
          "SELECT * FROM public.photo_cleanup_paths($1,$2)",
          [job.id, outsider],
        ),
        /claim/i,
      );
      await assert.rejects(
        asRole(
          "service_role",
          "SELECT public.finish_photo_cleanup($1,$2,false)",
          [job.id, outsider],
        ),
        /claim/i,
      );
    },
  );
  await check(
    "cannot mark a job complete while bytes remain; it becomes retryable",
    async () => {
      const result = await asRole(
        "service_role",
        "SELECT public.finish_photo_cleanup($1,$2,false) AS done",
        [job.id, job.claim_token],
      );
      assert.equal(result[0].done, false);
      assert.equal(
        (await db.query("SELECT state FROM lcr_private.photo_cleanup_jobs"))
          .rows[0].state,
        "pending",
      );
    },
  );
  await check(
    "failed worker leaves retry metadata without leaking arbitrary errors",
    async () => {
      job = await claim(property, owner);
      await asRole(
        "service_role",
        "SELECT public.finish_photo_cleanup($1,$2,true)",
        [job.id, job.claim_token],
      );
      assert.deepEqual(
        (
          await db.query(
            "SELECT state,last_error FROM lcr_private.photo_cleanup_jobs",
          )
        ).rows,
        [{ state: "pending", last_error: "storage_cleanup_failed" }],
      );
      assert.equal(await claim(property, owner), undefined);
      await db.exec(
        "UPDATE lcr_private.photo_cleanup_jobs SET available_at=now()-interval '1 second'",
      );
    },
  );
  await check(
    "expired claims can be recovered; old worker cannot acknowledge the new claim",
    async () => {
      const oldJob = await claim(property, owner);
      await db.exec(
        "UPDATE lcr_private.photo_cleanup_jobs SET locked_until=now()-interval '1 second'",
      );
      job = await claim(property, owner);
      assert.notEqual(job.claim_token, oldJob.claim_token);
      await assert.rejects(
        asRole(
          "service_role",
          "SELECT public.finish_photo_cleanup($1,$2,false)",
          [job.id, oldJob.claim_token],
        ),
        /claim/i,
      );
    },
  );
  await check(
    "pending status includes in-flight/backoff jobs and respects owner scope",
    async () => {
      assert.equal(
        (
          await asRole(
            "service_role",
            "SELECT public.photo_cleanup_pending($1,$2) AS pending",
            [property, owner],
          )
        )[0].pending,
        true,
      );
      assert.equal(
        (
          await asRole(
            "service_role",
            "SELECT public.photo_cleanup_pending($1,$2) AS pending",
            [property, outsider],
          )
        )[0].pending,
        false,
      );
      await assert.rejects(
        asRole(
          "authenticated",
          "SELECT public.photo_cleanup_pending(NULL,NULL)",
        ),
        /permission denied/,
      );
    },
  );
  await check(
    "completion after modeled Storage API removal is idempotent and preserves other folders",
    async () => {
      // Local metadata deletion models a successful Storage API removal; production only uses storage.remove.
      await db.query("DELETE FROM storage.objects WHERE name=$1", [
        `${owner}/${property}/one.png`,
      ]);
      assert.equal(
        (
          await asRole(
            "service_role",
            "SELECT public.finish_photo_cleanup($1,$2,false) AS done",
            [job.id, job.claim_token],
          )
        )[0].done,
        true,
      );
      assert.equal(await claim(property, owner), undefined);
      assert.deepEqual(
        (await db.query("SELECT name FROM storage.objects")).rows,
        [{ name: `${outsider}/${otherProperty}/other.png` }],
      );
    },
  );
  const retained = await createProperty(3);
  await db.query(
    "INSERT INTO public.leases(id,property_id,renter_id,start_date,end_date,monthly_rent) VALUES($1,$2,$3,'2026-10-13','2027-10-13',15000)",
    [lease, retained, renter],
  );
  for (const userId of [owner, agent, renter])
    await check(
      `lease involvement blocks account ${userId} without detaching listings or enqueuing cleanup`,
      async () => {
        assert.equal(
          (
            await asRole(
              "service_role",
              "SELECT public.account_deletion_allowed($1) AS allowed",
              [userId],
            )
          )[0].allowed,
          false,
        );
        const before = await count("lcr_private.photo_cleanup_jobs");
        await assert.rejects(
          db.query("DELETE FROM auth.users WHERE id=$1", [userId]),
          /lease|commission|retention/i,
        );
        assert.equal(await count("lcr_private.photo_cleanup_jobs"), before);
        assert.equal(
          (
            await db.query(
              "SELECT agent_id FROM public.properties WHERE id=$1",
              [retained],
            )
          ).rows[0].agent_id,
          agent,
        );
      },
    );
  await check(
    "failed listing delete with a lease preserves files and creates no job",
    async () => {
      const before = await count("lcr_private.photo_cleanup_jobs");
      await assert.rejects(
        db.query("DELETE FROM public.properties WHERE id=$1", [retained]),
        /foreign key/,
      );
      assert.equal(await count("lcr_private.photo_cleanup_jobs"), before);
    },
  );
  await check(
    "historical commission agent is blocked even after listing reassignment",
    async () => {
      await db.query(
        "INSERT INTO public.commissions(lease_id,agent_id,amount_mxn) VALUES($1,$2,1500)",
        [lease, agent],
      );
      await db.query("UPDATE public.properties SET agent_id=NULL WHERE id=$1", [
        retained,
      ]);
      assert.equal(
        (
          await asRole(
            "service_role",
            "SELECT public.account_deletion_allowed($1) AS allowed",
            [agent],
          )
        )[0].allowed,
        false,
      );
      await assert.rejects(
        db.query("DELETE FROM auth.users WHERE id=$1", [agent]),
        /lease|commission|retention/i,
      );
    },
  );
  const freeAgent = id(1, 5),
    freeOwner = id(1, 6);
  for (const userId of [freeAgent, freeOwner])
    await db.query("INSERT INTO auth.users(id) VALUES($1)", [userId]);
  const freeListing = await createProperty(4, freeOwner, freeAgent);
  await check(
    "agent with no retained deal can delete; assignment is cleared atomically and landlord listing remains",
    async () => {
      await db.query("DELETE FROM auth.users WHERE id=$1", [freeAgent]);
      assert.deepEqual(
        (
          await db.query(
            "SELECT landlord_id,agent_id FROM public.properties WHERE id=$1",
            [freeListing],
          )
        ).rows,
        [{ landlord_id: freeOwner, agent_id: null }],
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM lcr_private.photo_cleanup_jobs WHERE property_id=$1",
            [freeListing],
          )
        ).rows[0].n,
        0,
      );
    },
  );
  await check(
    "unexpected downstream restriction rolls back detachment, audit and jobs",
    async () => {
      const restricted = id(1, 7);
      await db.query("INSERT INTO auth.users(id) VALUES($1)", [restricted]);
      await createProperty(5, restricted, null);
      await createProperty(6, outsider, restricted);
      await db.exec(
        "CREATE TABLE public.extra_restriction(user_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT)",
      );
      await db.query("INSERT INTO public.extra_restriction VALUES($1)", [
        restricted,
      ]);
      await assert.rejects(
        db.query("DELETE FROM auth.users WHERE id=$1", [restricted]),
        /foreign key/,
      );
      assert.equal(
        (
          await db.query("SELECT agent_id FROM public.properties WHERE id=$1", [
            id(4, 6),
          ])
        ).rows[0].agent_id,
        restricted,
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM lcr_private.photo_cleanup_jobs WHERE owner_id=$1",
            [restricted],
          )
        ).rows[0].n,
        0,
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM lcr_private.account_deletions WHERE user_id=$1",
            [restricted],
          )
        ).rows[0].n,
        0,
      );
    },
  );
  await check(
    "successful account deletion enqueues listing photos and avatars after commit with no purge in SQL",
    async () => {
      await db.query(
        "INSERT INTO storage.objects(bucket_id,name) VALUES('property-photos',$1),('avatars',$2)",
        [`${freeOwner}/${freeListing}/photo.png`, `${freeOwner}/avatar.png`],
      );
      await db.query("DELETE FROM auth.users WHERE id=$1", [freeOwner]);
      assert.deepEqual(
        (
          await db.query(
            "SELECT bucket,prefix FROM lcr_private.photo_cleanup_jobs WHERE owner_id=$1 ORDER BY bucket",
            [freeOwner],
          )
        ).rows,
        [
          { bucket: "avatars", prefix: `${freeOwner}/` },
          { bucket: "property-photos", prefix: `${freeOwner}/${freeListing}/` },
        ],
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM storage.objects WHERE name LIKE $1",
            [`${freeOwner}/%`],
          )
        ).rows[0].n,
        2,
      );
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM lcr_private.account_deletions WHERE user_id=$1",
            [freeOwner],
          )
        ).rows[0].n,
        1,
      );
    },
  );
  await check(
    "deleted Auth IDs cannot be reused while avatar cleanup can run",
    async () => {
      await assert.rejects(
        db.query("INSERT INTO auth.users(id) VALUES($1)", [freeOwner]),
        /retired|deleted/i,
      );
    },
  );
  await check(
    "large folders and nested legacy paths are returned in bounded batches without spilling into prefix siblings",
    async () => {
      const big = await createProperty(8, outsider, null);
      await db.query(
        "INSERT INTO storage.objects(bucket_id,name) SELECT 'property-photos',$1||n||'.png' FROM generate_series(1,205) n",
        [`${outsider}/${big}/`],
      );
      await db.query(
        "INSERT INTO storage.objects(bucket_id,name) VALUES('property-photos',$1),('property-photos',$2)",
        [
          `${outsider}/${big}/legacy/nested.png`,
          `${outsider}/${big}-sibling/keep.png`,
        ],
      );
      await db.query("DELETE FROM public.properties WHERE id=$1", [big]);
      const bigJob = await claim(big, outsider);
      const first = await asRole(
        "service_role",
        "SELECT * FROM public.photo_cleanup_paths($1,$2)",
        [bigJob.id, bigJob.claim_token],
      );
      assert.equal(first.length, 200);
      for (const { path } of first)
        await db.query("DELETE FROM storage.objects WHERE name=$1", [path]);
      const rest = await asRole(
        "service_role",
        "SELECT * FROM public.photo_cleanup_paths($1,$2)",
        [bigJob.id, bigJob.claim_token],
      );
      assert.equal(rest.length, 6);
      assert.ok(
        rest.every(({ path }) => path.startsWith(`${outsider}/${big}/`)),
      );
    },
  );
  await check(
    "legacy profile audit hooks still allow unblocked deletion and retain their audit row",
    async () => {
      await db.exec(
        source(
          "supabase/migrations/20260213180000_audit_logs_and_profile_role_trigger.sql",
        ),
      );
      await db.exec(
        source(
          "supabase/migrations/20260213200000_profile_deletion_audit_trigger.sql",
        ),
      );
      const auditedUser = id(1, 9);
      await db.query("INSERT INTO auth.users(id) VALUES($1)", [auditedUser]);
      await db.query("DELETE FROM auth.users WHERE id=$1", [auditedUser]);
      assert.equal(
        (
          await db.query(
            "SELECT count(*)::int AS n FROM public.audit_logs WHERE metadata->>'deleted_profile_id'=$1",
            [auditedUser],
          )
        ).rows[0].n,
        1,
      );
    },
  );
  await db.exec(`CREATE SCHEMA vault; CREATE SCHEMA net; CREATE SCHEMA cron;
    CREATE TABLE vault.decrypted_secrets(name text,decrypted_secret text);
    CREATE TABLE public.test_dispatch_requests(id bigserial,url text,headers jsonb,body jsonb);
    CREATE FUNCTION net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) RETURNS bigint LANGUAGE plpgsql AS $$
      DECLARE request_id bigint; BEGIN INSERT INTO public.test_dispatch_requests(url,headers,body) VALUES($1,$2,$3) RETURNING id INTO request_id; RETURN request_id; END $$;
    CREATE TABLE cron.job(jobname text PRIMARY KEY,schedule text,command text);
    CREATE FUNCTION cron.schedule(text,text,text) RETURNS bigint LANGUAGE plpgsql AS $$ BEGIN INSERT INTO cron.job VALUES($1,$2,$3); RETURN 1; END $$;
    CREATE FUNCTION cron.unschedule(text) RETURNS boolean LANGUAGE plpgsql AS $$ BEGIN DELETE FROM cron.job WHERE jobname=$1; RETURN true; END $$;
  `);
  const schedule = source(
    "supabase/operations/install-photo-cleanup-schedule.sql",
  ).replace(/^CREATE EXTENSION[^\n]*\n/gm, "");
  await check(
    "scheduler installation fails closed without Vault settings and rolls back",
    async () => {
      await assert.rejects(db.exec(schedule), /Provision/);
      await db.exec("ROLLBACK");
      assert.equal(
        (
          await db.query(
            "SELECT to_regprocedure('lcr_private.dispatch_photo_cleanup()') AS f",
          )
        ).rows[0].f,
        null,
      );
    },
  );
  const secret = "synthetic-local-only-worker-secret-123456";
  await db.query(
    "INSERT INTO vault.decrypted_secrets VALUES('photo_cleanup_project_url',$1),('photo_cleanup_secret',$2)",
    ["https://kcabxjlytexswalqdvut.supabase.co", secret],
  );
  await check(
    "reviewed scheduler installs twice with one job and no credential in cron text",
    async () => {
      await db.exec(schedule);
      await db.exec(schedule);
      assert.deepEqual((await db.query("SELECT * FROM cron.job")).rows, [
        {
          jobname: "lcr-photo-cleanup",
          schedule: "* * * * *",
          command: "SELECT lcr_private.dispatch_photo_cleanup()",
        },
      ]);
    },
  );
  for (const role of ["anon", "authenticated", "service_role"])
    await check(`${role} cannot invoke privileged dispatcher`, async () => {
      await assert.rejects(
        asRole(role, "SELECT lcr_private.dispatch_photo_cleanup()"),
        /permission denied/,
      );
    });
  await check(
    "dispatcher uses trusted Vault URL/secret and ignores forged request headers",
    async () => {
      await db.query("SELECT set_config('request.headers',$1,false)", [
        JSON.stringify({ host: "attacker.invalid", apikey: "forged" }),
      ]);
      await db.exec("SELECT lcr_private.dispatch_photo_cleanup()");
      assert.deepEqual(
        (
          await db.query(
            "SELECT url,headers,body FROM public.test_dispatch_requests",
          )
        ).rows,
        [
          {
            url: "https://kcabxjlytexswalqdvut.supabase.co/functions/v1/delete-property-photos",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${secret}`,
            },
            body: {},
          },
        ],
      );
    },
  );
  await check(
    "dispatcher rejects unreviewed destination without making a request",
    async () => {
      await db.exec(
        "UPDATE vault.decrypted_secrets SET decrypted_secret='https://attacker.invalid' WHERE name='photo_cleanup_project_url'",
      );
      await assert.rejects(
        db.exec("SELECT lcr_private.dispatch_photo_cleanup()"),
        /configuration/,
      );
      assert.equal(await count("public.test_dispatch_requests"), 1);
    },
  );
  await check("empty queue never makes network calls", async () => {
    await db.exec("UPDATE lcr_private.photo_cleanup_jobs SET state='done'");
    assert.equal(
      (
        await db.query(
          "SELECT lcr_private.dispatch_photo_cleanup() AS request_id",
        )
      ).rows[0].request_id,
      null,
    );
    assert.equal(await count("public.test_dispatch_requests"), 1);
  });
  console.log(`${checks} photo cleanup/account database checks passed`);
} finally {
  await db.close();
}
