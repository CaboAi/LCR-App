// Local browser fixture. Auth/REST transports are synthetic; signing uses real SQL.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { Buffer } from "node:buffer";
import { localDatabase, ids, asActor } from "./test-lease-lifecycle.mjs";
import { createLeaseExecutionHandler } from "../supabase/functions/_shared/lease-handler.ts";

let db;
let bytes = new Map();
let journal = [];
async function reset() {
  if (db) await db.close();
  db = await localDatabase();
  await db.exec(
    readFileSync(
      new URL(
        "../supabase/migrations/20261012040000_remove_payments.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    "ALTER TABLE leases ADD COLUMN created_at timestamptz DEFAULT now(); ALTER TABLE leads ADD COLUMN property_id uuid, ADD COLUMN renter_id uuid, ADD COLUMN message text, ADD COLUMN created_at timestamptz DEFAULT now(), ADD COLUMN updated_at timestamptz DEFAULT now()",
  );
  await db.exec(
    "UPDATE profiles SET full_name=CASE role WHEN 'owner' THEN 'Local Landlord' WHEN 'agent' THEN 'Local Agent' ELSE 'Local Renter' END",
  );
  bytes = new Map();
  journal = [];
}
await reset();
function session(role) {
  const id = ids[role];
  const claims = {
    sub: id,
    role: "authenticated",
    is_anonymous: false,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
  const token =
    [{ alg: "HS256", typ: "JWT" }, claims]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".local-test-signature";
  return {
    access_token: token,
    refresh_token: "local-refresh",
    token_type: "bearer",
    expires_in: 3600,
    expires_at: claims.exp,
    user: {
      id,
      email: `${role}@local.test`,
      role: "authenticated",
      aud: "authenticated",
      app_metadata: { provider: "email" },
      user_metadata: {},
      is_anonymous: false,
      created_at: new Date().toISOString(),
    },
  };
}
function actor(headers) {
  try {
    return JSON.parse(
      Buffer.from(
        headers.get("authorization").split(" ")[1].split(".")[1],
        "base64url",
      ),
    ).sub;
  } catch {
    return null;
  }
}
const profile = (id) => ({
  id,
  role: id === ids.owner ? "landlord" : id === ids.agent ? "agent" : "renter",
  full_name:
    id === ids.owner
      ? "Local Landlord"
      : id === ids.agent
        ? "Local Agent"
        : "Local Renter",
  email: "fixture@local.test",
  avatar_url: null,
});
async function property() {
  const row = (await db.query("SELECT * FROM properties")).rows[0];
  return {
    ...row,
    description: "Local Villa",
    bedrooms: 2,
    bathrooms: 1,
    property_type: "apartment",
    photos: [],
    amenities: [],
    available_from: "2026-10-01",
    created_at: "2026-10-01T12:00:00Z",
    profiles: profile(ids.owner),
  };
}
function adminClient() {
  return {
    from(table) {
      let payload;
      let id;
      const query = {
        select() {
          return query;
        },
        eq(column, value) {
          if (column === "id") id = value;
          return query;
        },
        insert(value) {
          payload = value;
          return query;
        },
        async maybeSingle() {
          return query.single();
        },
        async single() {
          try {
            if (payload && table === "leases") {
              const leaseId = randomUUID();
              const row = (
                await db.query(
                  "INSERT INTO leases(id,property_id,renter_id,monthly_rent,status,start_date,end_date) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *",
                  [
                    leaseId,
                    payload.property_id,
                    payload.renter_id,
                    payload.monthly_rent,
                    payload.status,
                    payload.start_date,
                    payload.end_date,
                  ],
                )
              ).rows[0];
              return { data: row, error: null };
            }
            const row = (
              await db.query(`SELECT * FROM ${table} WHERE id=$1`, [id])
            ).rows[0];
            return { data: row ?? null, error: null };
          } catch (error) {
            return { data: null, error };
          }
        },
      };
      return query;
    },
  };
}
const handler = createLeaseExecutionHandler({
  getAuthUser: async (token) => {
    const id = actor(new Headers({ authorization: `Bearer ${token}` }));
    return Object.values(ids).includes(id) ? { id, is_anonymous: false } : null;
  },
  getAdminClient: adminClient,
  executionEnabled: true,
});
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
  "Access-Control-Expose-Headers": "content-range",
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
async function api(req) {
  const url = new URL(req.url);
  const path = url.pathname;
  const user = actor(req.headers);
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (path === "/__reset") {
    await reset();
    return json({ ok: true });
  }
  if (path.startsWith("/__session/"))
    return json(session(path.split("/").pop()));
  if (path === "/__state")
    return json({
      leases: (await db.query("SELECT * FROM leases")).rows,
      leads: (await db.query("SELECT * FROM leads")).rows,
      journal,
    });
  journal.push({ method: req.method, path });
  if (path === "/auth/v1/user") return json(profile(user));
  if (path === "/auth/v1/logout") return json({});
  if (path === "/functions/v1/lease-execution") {
    const result = await handler(req);
    return new Response(result.body, {
      status: result.status,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
  if (path === "/rest/v1/rpc/finalize_lease_signature") {
    const input = await req.json();
    const { rows } = await asActor(
      db,
      user,
      "SELECT public.finalize_lease_signature($1,$2,$3,$4,$5) AS result",
      [
        input.p_lease_id,
        input.p_version_id,
        input.p_consent_version,
        input.p_language,
        input.p_accepted,
      ],
    );
    return json(rows[0].result);
  }
  if (path.startsWith("/storage/v1/object/sign/leases/")) {
    const objectName = path.replace("/storage/v1/object/sign/leases/", "");
    if (req.method === "POST") {
      const result = await asActor(
        db,
        user,
        "SELECT lcr_private.can_read_lease_object($1) AS allowed",
        [objectName],
      );
      if (!result.rows[0].allowed) return json({ message: "Forbidden" }, 403);
      return json({
        signedURL: `/object/sign/leases/${objectName}?token=local-only`,
      });
    }
    const saved = bytes.get(`leases/${objectName}`);
    return saved
      ? new Response(saved.body, {
          headers: { ...cors, "Content-Type": saved.mime },
        })
      : json({ message: "Missing object" }, 404);
  }
  if (path.startsWith("/storage/v1/object/")) {
    const key = path
      .replace("/storage/v1/object/authenticated/", "")
      .replace("/storage/v1/object/", "");
    if (req.method === "POST") {
      let blob;
      if (req.headers.get("content-type")?.includes("multipart/form-data")) {
        const form = await req.formData();
        blob = form.get("") ?? form.get("file");
      } else blob = await req.blob();
      if (!blob || typeof blob.arrayBuffer !== "function")
        throw new Error("Missing upload bytes");
      const body = Buffer.from(await blob.arrayBuffer());
      const mime = key.endsWith(".png") ? "image/png" : "application/pdf";
      await asActor(
        db,
        user,
        "INSERT INTO storage.objects(bucket_id,name,owner_id,metadata) VALUES('leases',$1,$2,$3)",
        [
          key.replace(/^leases\//, ""),
          user,
          { size: body.length, mimetype: mime },
        ],
      );
      bytes.set(key, { body, mime });
      return json({ Key: key, Id: randomUUID() });
    }
    const saved = bytes.get(key);
    if (!saved) return json({ error: "Missing local object" }, 404);
    return new Response(saved.body, {
      headers: { ...cors, "Content-Type": saved.mime },
    });
  }
  if (path.startsWith("/rest/v1/")) {
    const table = path.split("/").pop();
    let rows = [];
    if (table === "profiles")
      rows = [
        profile(
          (url.searchParams.get("id") || `eq.${user}`).replace(/^eq\./, ""),
        ),
      ];
    if (table === "properties") rows = [await property()];
    if (table === "leads") {
      if (req.method === "POST") {
        const body = await req.json();
        await db.query(
          "INSERT INTO leads(id,property_id,renter_id,status,message) VALUES($1,$2,$3,$4,$5)",
          [
            randomUUID(),
            body.property_id,
            body.renter_id,
            body.status,
            body.message,
          ],
        );
      }
      if (req.method === "PATCH") {
        const body = await req.json();
        await db.query("UPDATE leads SET status=$1 WHERE id=$2", [
          body.status,
          url.searchParams.get("id").replace(/^eq\./, ""),
        ]);
      }
      rows = (await db.query("SELECT * FROM leads")).rows;
      rows = await Promise.all(
        rows.map(async (row) => ({
          ...row,
          properties: await property(),
          profiles: profile(row.renter_id),
          property: await property(),
        })),
      );
    }
    if (table === "commissions") {
      rows = (await db.query("SELECT * FROM commissions")).rows;
      rows = await Promise.all(
        rows.map(async (row) => ({
          ...row,
          leases: {
            id: row.lease_id,
            renter_id: ids.renter,
            properties: await property(),
          },
        })),
      );
    }
    if (table === "leases") {
      rows = (await db.query("SELECT * FROM leases")).rows;
      rows = await Promise.all(
        rows.map(async (row) => ({
          ...row,
          properties: await property(),
          renter: profile(row.renter_id),
        })),
      );
    }
    for (const key of ["id", "renter_id", "property_id", "status"]) {
      const filter = url.searchParams.get(key);
      if (filter?.startsWith("eq."))
        rows = rows.filter((row) => row[key] === filter.slice(3));
    }
    if (req.method === "HEAD")
      return new Response(null, {
        headers: { ...cors, "content-range": `0-0/${rows.length}` },
      });
    const single = req.headers
      .get("accept")
      ?.includes("application/vnd.pgrst.object+json");
    return json(single ? (rows[0] ?? null) : rows);
  }
  return null;
}
const server = createServer(async (incoming, outgoing) => {
  try {
    const chunks = [];
    for await (const chunk of incoming) chunks.push(chunk);
    const req = new Request(`http://127.0.0.1:8879${incoming.url}`, {
      method: incoming.method,
      headers: incoming.headers,
      ...(["GET", "HEAD"].includes(incoming.method)
        ? {}
        : { body: Buffer.concat(chunks), duplex: "half" }),
    });
    let response = await api(req);
    if (!response) {
      const relative = decodeURIComponent(new URL(req.url).pathname);
      let file = resolve("dist", `.${relative}`);
      if (!file.startsWith(resolve("dist") + sep) && file !== resolve("dist"))
        throw new Error("Invalid static path");
      try {
        response = new Response(readFileSync(file), {
          headers: {
            "Content-Type":
              extname(file) === ".js"
                ? "text/javascript"
                : extname(file) === ".ttf"
                  ? "font/ttf"
                  : "application/octet-stream",
          },
        });
      } catch {
        response = new Response(readFileSync("dist/index.html"), {
          headers: { "Content-Type": "text/html" },
        });
      }
    }
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    outgoing.writeHead(500, { ...cors, "Content-Type": "application/json" });
    outgoing.end(JSON.stringify({ message: error.message, code: error.code }));
    console.error(error.message);
  }
});
server.listen(8879, "127.0.0.1", () =>
  console.log(
    "Local lifecycle fixture on http://127.0.0.1:8879; no hosted connections",
  ),
);
