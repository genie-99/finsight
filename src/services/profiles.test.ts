import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";

const a = "00000000-0000-4000-8000-000000000001";
const b = "00000000-0000-4000-8000-000000000002";
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role authenticated;
    create role anon;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select current_setting('request.jwt.claim.sub', true)::uuid $$;
    grant usage on schema auth to authenticated;
    insert into auth.users values ('${a}'), ('${b}');
  `);
  const migration = new URL("../../supabase/migrations/0001_profiles.sql", import.meta.url);
  await db.exec(await readFile(migration, "utf8"));
  await db.exec(`insert into public.profiles(user_id, terms_version) values ('${b}', 'older')`);
});
afterAll(async () => { await db?.close(); });

it("본인 동의만 저장·갱신하고 타인의 행은 읽거나 수정할 수 없다", async () => {
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${a}'`);
  await db.query("insert into profiles(user_id, terms_version) values ($1, 'older')", [a]);
  await db.query("update profiles set terms_version = 'newer' where user_id = $1", [a]);
  expect((await db.query("select user_id, terms_version from profiles")).rows)
    .toEqual([{ user_id: a, terms_version: "newer" }]);
  await expect(db.query("insert into profiles(user_id, terms_version) values ($1, 'newer') on conflict(user_id) do update set terms_version = excluded.terms_version", [b])).rejects.toThrow();
  expect((await db.query("update profiles set terms_version = 'newer' where user_id = $1 returning user_id", [b])).rows).toEqual([]);
  await expect(db.query("delete from profiles where user_id = $1", [a])).rejects.toThrow();
});

it("비로그인 사용자의 프로필 접근을 차단하고 계정 삭제 시 동의도 지운다", async () => {
  await db.exec("reset role; set role anon");
  await expect(db.query("select * from profiles")).rejects.toThrow();
  await expect(db.query("insert into profiles(user_id, terms_version) values ($1, 'newer')", [b])).rejects.toThrow();
  await db.exec("reset role");
  await db.query("delete from auth.users where id = $1", [b]);
  expect((await db.query("select user_id from profiles where user_id = $1", [b])).rows).toEqual([]);
});
