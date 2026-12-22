// a stand-in for supabase: the real rules from supabase/schema.sql in a small postgres inside node,
// behind the few addresses the app uses
const fs = require("fs");
const path = require("path");

const URL_BASE = "https://cloud.test";
const people = {
  ada: { id: "00000000-0000-4000-8000-00000000000a", user_metadata: { user_name: "ada" } },
  bob: { id: "00000000-0000-4000-8000-00000000000b", user_metadata: { user_name: "bob" } }
};

async function createCloud() {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = await PGlite.create();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    insert into auth.users values ('${people.ada.id}'), ('${people.bob.id}');
  `);
  await db.exec(fs.readFileSync(path.join(__dirname, "../supabase/schema.sql"), "utf8"));

  const cloud = { db, isDown: false, isRevoked: false, requests: [], signInAs: "ada" };

  // run something the way supabase does for a signed in person, or for a visitor without a name
  cloud.as = (name, action) => db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [name ? people[name].id : ""]);
    await tx.exec(`set local role ${name ? "authenticated" : "anon"}`);
    return action(tx);
  });

  cloud.save = (name, rows) => cloud.as(name, (tx) => tx.query(`
    insert into public.records (kind, id, data, deleted, changed_at)
    select kind, id, data, deleted, changed_at from jsonb_to_recordset($1::jsonb)
      as r(kind text, id text, data jsonb, deleted boolean, changed_at timestamptz)
    on conflict (user_id, kind, id) do update
      set data = excluded.data, deleted = excluded.deleted, changed_at = excluded.changed_at`, [JSON.stringify(rows)]));

  cloud.titles = async (name) => (await cloud.as(name, (tx) => tx.query(
    "select data->>'title' as title from public.records where kind = 'task' and not deleted order by 1"))).rows.map((row) => row.title);

  const tokens = (name) => ({ access_token: "access-" + name, refresh_token: "refresh-" + name, expires_in: 3600, user: people[name] });

  async function answer(request) {
    const url = new URL(request.url());
    const body = request.postDataJSON();
    const name = (request.headers().authorization || "").replace("Bearer access-", "");
    if (url.pathname === "/auth/v1/token") {
      if (url.searchParams.get("grant_type") === "pkce") {
        return body.auth_code === "good-code" && body.code_verifier ? [200, tokens(cloud.signInAs)] : [400, {}];
      }
      return cloud.isRevoked ? [400, {}] : [200, tokens(body.refresh_token.replace("refresh-", ""))];
    }
    if (!people[name] || cloud.isRevoked) return [401, {}];
    if (url.pathname === "/auth/v1/logout") return [204];
    if (url.pathname === "/rest/v1/rpc/delete_account") {
      await cloud.as(name, (tx) => tx.query("select public.delete_account()"));
      return [204];
    }
    if (request.method() === "POST") {
      await cloud.save(name, body);
      return [201];
    }
    const after = url.searchParams.get("rev").replace("gt.", "");
    const result = await cloud.as(name, (tx) => tx.query(
      "select kind, id, data, deleted, changed_at, rev from public.records where rev > $1 order by rev limit $2",
      [after, url.searchParams.get("limit")]));
    return [200, result.rows];
  }

  // give a page this cloud, a sign in goes straight back to the app
  cloud.connect = async (context) => {
    await context.route("**/js/cloud-config.js", (route) => route.fulfill({
      contentType: "text/javascript", body: `export const CLOUD_URL = "${URL_BASE}"; export const CLOUD_KEY = "sb_publishable_test";`
    }));
    await context.route(URL_BASE + "/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
      if (cloud.isDown) return route.abort();
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
      cloud.requests.push(request.method() + " " + url.pathname);
      if (url.pathname === "/auth/v1/authorize") {
        cloud.authorize = url.searchParams;
        // a page that goes on by itself, because webkit can not be given a made up redirect
        const next = url.searchParams.get("redirect_to") + (cloud.isDenied ? "?error=access_denied" : "?code=good-code");
        return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(next)})</script>` });
      }
      try {
        const [status, data] = await answer(request);
        await route.fulfill({ status, headers, contentType: "application/json", body: data === undefined ? "" : JSON.stringify(data) });
      } catch (error) {
        await route.fulfill({ status: 403, headers, contentType: "application/json", body: JSON.stringify({ message: error.message }) });
      }
    });
  };
  return cloud;
}

module.exports = { createCloud, people };
