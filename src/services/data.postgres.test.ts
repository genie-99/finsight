import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";

const a = "00000000-0000-4000-8000-000000000001";
const b = "00000000-0000-4000-8000-000000000002";
const serverKey = randomUUID();
const fingerprint = createHash("sha256").update(serverKey).digest("hex");
const migrations = new URL("../../supabase/migrations/", import.meta.url);
const bootstrap = `
  create role authenticated;
  create role anon;
  create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated;
  insert into auth.users values ('${a}'), ('${b}');
  -- Hosted projects can grant API roles access to new public objects by default.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`;
const configureServer = `insert into finsight_private.storage_config(singleton, proof_sha256)
  values (true, '${fingerprint}') on conflict (singleton) do update set proof_sha256 = excluded.proof_sha256;`;
let db: PGlite;
let schema: string;

function session(user: string, key?: string) {
  return `reset role; set role authenticated; set request.jwt.claim.sub = '${user}';
    set request.headers = '${JSON.stringify(key ? { "x-finsight-storage": key } : {})}'`;
}
function row(day: number, amount = day * 100) {
  return { occurred_on: `2026-11-${String(day).padStart(2, "0")}`, merchant: "가상상점",
    amount_krw: amount, category: "기타", subscription_kind: null };
}

async function sql<T>(query: string, params: unknown[] = []) {
  return (await db.query<T>(query, params)).rows;
}
function startQuery(kind = "upload", plan = "pro", unread = 0) {
  return `select public.start_ai_attempt('${kind}', '${plan}', '가상카드',
    '2026-11-01', '2026-11-30', ${unread}) as result`;
}
async function start(kind = "upload", plan = "pro", unread = 0) {
  const [{ result }] = await sql<{ result: { status: string; id?: string } }>(startQuery(kind, plan, unread));
  return result;
}
async function attempt(kind = "upload", plan = "pro") {
  const result = await start(kind, plan);
  expect(result.status).toBe("started");
  return result.id!;
}
function replace(id: string, rows = [row(1), row(15), row(30)], unread = 0) {
  return db.query("select replace_transactions($1, '가상카드', '2026-11-01', '2026-11-30', $2, $3)", [
    id, unread, JSON.stringify(rows),
  ]);
}
function save(id: string, summary = "가상의 요약", month = "2026-11") {
  return db.query("select save_insight($1, $2, $3)", [id, month, JSON.stringify({ summary, tips: [] })]);
}
function erase() {
  return db.query("select delete_analysis_data()");
}
function amounts() {
  return sql("select amount_krw::int from transactions order by occurred_on");
}

beforeAll(async () => {
  db = new PGlite();
  const files = (await readdir(migrations)).filter(file => file.endsWith(".sql")).sort();
  schema = (await Promise.all(files.map(file => readFile(new URL(file, migrations), "utf8")))).join("\n");
  await db.exec(bootstrap + schema);
});
afterAll(async () => { await db?.close(); });
beforeEach(async () => {
  await db.exec("reset role");
  await db.exec(configureServer);
  await db.exec(`truncate transactions, insights, ai_attempts; ${session(a, serverKey)}`);
});

it("처리 중에는 종류가 달라도 막고 다른 계정의 작업은 독립적으로 시작한다", async () => {
  await attempt("upload", "free");
  expect(await start("insight")).toMatchObject({ status: "busy" });
  await db.exec(session(b, serverKey));
  await attempt("insight");
  expect(await sql("select kind, status from ai_attempts")).toEqual([{ kind: "insight", status: "processing" }]);
});

it("실패는 성공 횟수를 쓰지 않고 무료 1회·프로 5회 및 하향 전환 한도를 적용한다", async () => {
  const failed = await attempt("upload", "free");
  await db.query("update ai_attempts set status = 'failed' where id = $1", [failed]);
  await replace(await attempt("upload", "free"));
  expect(await start("upload", "free")).toMatchObject({ status: "usage_limit" });
  for (let i = 0; i < 4; i++) await replace(await attempt());
  expect(await start()).toMatchObject({ status: "usage_limit" });
  expect(await start("upload", "free")).toMatchObject({ status: "usage_limit" });
  expect(await amounts()).toEqual([{ amount_krw: 100 }, { amount_krw: 1500 }, { amount_krw: 3000 }]);
  expect(await sql("select count(*)::int from ai_attempts")).toEqual([{ count: 6 }]);
});

it("무료 요약은 차단하고 프로 요약은 월 5번까지 같은 달을 갱신한다", async () => {
  expect(await start("insight", "free")).toMatchObject({ status: "pro_required" });
  for (let i = 1; i <= 4; i++) await save(await attempt("insight"), `요약 ${i}`);
  await save(await attempt("insight"), "다른 달", "2026-10");
  expect(await start("insight")).toMatchObject({ status: "usage_limit" });
  expect(await sql("select month, body->>'summary' as summary from insights order by month")).toEqual([
    { month: "2026-10", summary: "다른 달" }, { month: "2026-11", summary: "요약 4" },
  ]);
  await attempt("upload", "free");
});

it("월별 요약을 갱신하다 실패하면 이전 요약과 성공 횟수를 보존한다", async () => {
  await save(await attempt("insight"), "이전 요약");
  const id = await attempt("insight");
  await expect(db.query("select save_insight($1, '2026-11', '{}')", [id])).rejects.toThrow();
  expect(await sql("select body->>'summary' as summary from insights")).toEqual([{ summary: "이전 요약" }]);
  expect(await sql("select status from ai_attempts where id = $1", [id])).toEqual([{ status: "processing" }]);
});

it("한국 시간 월초 이전의 시도는 제외하고 실패 포함 10회 한도를 종류별로 적용한다", async () => {
  await db.exec(`reset role;
    insert into ai_attempts(user_id, kind, status, started_at)
    select '${a}', 'upload', 'failed',
      (date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul') - interval '1 second'
    from generate_series(1,10);
    insert into ai_attempts(user_id, kind, status, started_at)
    select '${a}', 'upload', 'failed', date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul'
    from generate_series(1,9);
    ${session(a, serverKey)}`);
  const last = await attempt("upload", "free");
  await db.query("update ai_attempts set status = 'failed' where id = $1", [last]);
  expect(await start()).toMatchObject({ status: "attempt_limit" });
  await attempt("insight");
});

it("6분이 지난 작업은 늦은 결과를 저장하지 못하고 새 시도가 이전 작업을 정리한다", async () => {
  const old = await attempt();
  await db.exec(`reset role; update ai_attempts set started_at = now() - interval '6 minutes'; ${session(a, serverKey)}`);
  await expect(replace(old)).rejects.toMatchObject({ code: "PT409" });
  await attempt();
  expect(await sql("select status from ai_attempts where id = $1", [old])).toEqual([{ status: "failed" }]);
  await expect(replace(old)).rejects.toMatchObject({ code: "PT409" });
});

it("부분 파일은 확인 기간 안의 기존 행을 보존하고 빈 기간에서는 저장한다", async () => {
  const partial = await start("upload", "pro", 1);
  expect(partial.status).toBe("started");
  await replace(partial.id!, [row(1), row(15), row(30)], 1);
  expect(await start("upload", "pro", 1)).toMatchObject({ status: "overlap" });
  const id = await attempt();
  await expect(replace(id, [row(1), row(30)], 1)).rejects.toMatchObject({ code: "PT409" });
  expect(await amounts()).toEqual([{ amount_krw: 100 }, { amount_krw: 1500 }, { amount_krw: 3000 }]);
  expect(await sql("select status from ai_attempts where id = $1", [id])).toEqual([{ status: "processing" }]);
});

it("교체 범위는 같은 카드와 양끝 포함 기간이며 잘못된 새 행은 성공 기록까지 롤백한다", async () => {
  await replace(await attempt());
  await db.exec(`reset role;
    insert into transactions(user_id, source, occurred_on, merchant, amount_krw, category) values
      ('${a}', '다른카드', '2026-11-15', '가상상점', 7, '기타'),
      ('${a}', '가상카드', '2026-12-01', '가상상점', 8, '기타');
    ${session(a, serverKey)}`);
  const id = await attempt();
  await expect(replace(id, [row(1), { ...row(2), category: "잘못된 값" }])).rejects.toThrow();
  await expect(replace(id, [{ ...row(1), occurred_on: "2026-10-31" }])).rejects.toThrow();
  expect(await amounts()).toHaveLength(5);
  await replace(id, [row(1, 0), row(30, -50000)]);
  expect(await amounts()).toEqual([0, 7, -50000, 8].map(amount_krw => ({ amount_krw })));
  await expect(replace(id)).rejects.toMatchObject({ code: "PT409" });
});

it.each(["upload", "insight"])("전체 삭제는 완료 결과를 지우고 처리 중인 %s 결과의 재등장을 막는다", async kind => {
  await replace(await attempt("upload", "free"));
  await save(await attempt("insight"));
  const pending = await attempt(kind);
  await db.exec(session(b, serverKey));
  await replace(await attempt());
  await save(await attempt("insight"));
  await db.exec(session(a)); // 가입 동의나 저장 서버 자격 없이도 본인 데이터 삭제 가능
  await erase();
  await erase();
  await db.exec(session(a, serverKey));
  await expect(kind === "upload" ? replace(pending) : save(pending)).rejects.toMatchObject({ code: "PT409" });
  expect(await amounts()).toEqual([]);
  expect(await sql("select * from insights")).toEqual([]);
  expect(await start("upload", "free")).toMatchObject({ status: "usage_limit" });
  expect(await sql("select status from ai_attempts order by started_at")).toEqual([
    { status: "succeeded" }, { status: "succeeded" }, { status: "failed" },
  ]);
  await db.exec(session(b, serverKey));
  expect(await amounts()).toHaveLength(3);
  expect(await sql("select * from insights")).toHaveLength(1);
});

it("익명·회원에게 한도 선택, 저장 위조, 성공 횟수 변조 권한이 없다", async () => {
  const id = await attempt();
  for (const key of [undefined, "wrong"]) {
    await db.exec(session(a, key));
    await expect(start()).rejects.toMatchObject({ code: "42501" });
    await expect(replace(id)).rejects.toMatchObject({ code: "42501" });
    await expect(save(id)).rejects.toMatchObject({ code: "42501" });
    for (const query of [
      "insert into ai_attempts default values", "insert into transactions default values",
      "insert into insights default values", "update ai_attempts set status = 'succeeded'",
      "update ai_attempts set started_at = now()", "delete from ai_attempts",
      "select * from finsight_private.storage_config", "delete from finsight_private.storage_config",
    ]) await expect(db.query(query)).rejects.toMatchObject({ code: "42501" });
  }
  await db.exec("reset role; set role anon");
  for (const query of ["select * from transactions", "select * from insights", "select * from ai_attempts",
    startQuery(), "select delete_analysis_data()"]) {
    await expect(db.query(query)).rejects.toMatchObject({ code: "42501" });
  }
});

it("본인 행만 읽고 삭제하며 다른 사람의 시도나 종류가 다른 시도는 완료하지 못한다", async () => {
  await replace(await attempt());
  await save(await attempt("insight"));
  const pending = await attempt("insight");
  await expect(replace(pending)).rejects.toMatchObject({ code: "PT409" });
  await db.exec(session(b, serverKey));
  for (const table of ["transactions", "insights", "ai_attempts"]) {
    expect(await sql(`select * from ${table}`)).toEqual([]);
  }
  await db.exec("delete from transactions; delete from insights; update ai_attempts set status = 'failed'");
  await expect(save(pending)).rejects.toMatchObject({ code: "PT409" });
  await db.exec(session(a));
  expect(await sql("select * from insights")).toEqual([]); // 유료 요약은 서버를 통해서만 읽는다.
  expect(await sql("update ai_attempts set status = 'failed' where status = 'succeeded' returning id")).toEqual([]);
  await db.exec(session(a, serverKey));
  await save(pending);
  expect(await amounts()).toHaveLength(3);
  expect(await sql("select * from insights")).toHaveLength(1);
  await db.exec(`reset role; delete from auth.users where id = '${a}'`);
  for (const table of ["transactions", "insights", "ai_attempts"]) {
    expect(await sql(`select * from ${table}`)).toEqual([]);
  }
  await db.query("insert into auth.users values ($1)", [a]);
});

// PGlite는 연결 하나를 사용한다. 지정한 로컬 이미지가 있으면 독립 세션의 경합도 재현한다.
const dockerImage = process.env.FINSIGHT_TEST_POSTGRES_IMAGE;
it.runIf(dockerImage)("PostgreSQL 연결 10개가 경합해도 한 시도만 열리고 저장과 삭제 순서가 보장된다", async () => {
  const exec = promisify(execFile);
  const container = `finsight-storage-test-${randomUUID()}`;
  const docker = (...args: string[]) => exec("docker", args, { timeout: 15000 });
  const psql = async (statement: string) => (await docker("exec", container, "psql",
    "-h", "127.0.0.1", "-XqAt", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-c", statement)).stdout.trim();
  try {
    await docker("run", "-d", "--rm", "--pull=never", "--network", "none", "--name", container,
      "-e", "POSTGRES_HOST_AUTH_METHOD=trust", dockerImage!);
    await expect.poll(async () => {
      try { return await psql("select 1"); } catch { return ""; }
    }, { timeout: 20000 }).toBe("1");
    await psql(bootstrap + schema + configureServer);
    const asMember = (query: string) => psql(session(a, serverKey) + ";" + query);
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => asMember(startQuery())));
    const started = outcomes.map(line => JSON.parse(line)).filter(result => result.status === "started");
    expect(started).toHaveLength(1);
    expect(outcomes.filter(line => JSON.parse(line).status === "busy")).toHaveLength(9);
    const id = started[0].id;
    const write = `select replace_transactions('${id}', '가상카드', '2026-11-01', '2026-11-30', 0,
      '${JSON.stringify([row(1)])}')`;
    const results = await Promise.allSettled([asMember(write), asMember("select delete_analysis_data()")]);
    expect(results[1].status).toBe("fulfilled");
    if (results[0].status === "rejected") expect(results[0].reason.stderr).toContain("attempt_inactive");
    expect(await asMember("select count(*) from transactions")).toBe("0");
    expect(await asMember("select count(*) from ai_attempts where status = 'processing'")).toBe("0");
  } finally {
    await docker("rm", "-fv", container).catch(() => {});
  }
}, 45000);
