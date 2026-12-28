import { createHash, randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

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

it("실패는 성공 횟수를 쓰지 않고 무료 2회·프로 5회 및 하향 전환 한도를 적용한다", async () => {
  const failed = await attempt("upload", "free");
  await db.query("update ai_attempts set status = 'failed' where id = $1", [failed]);
  for (let i = 0; i < 2; i++) await replace(await attempt("upload", "free"));
  expect(await start("upload", "free")).toMatchObject({ status: "usage_limit" });
  for (let i = 0; i < 3; i++) await replace(await attempt());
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
  for (let i = 0; i < 2; i++) await replace(await attempt("upload", "free"));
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
    { status: "succeeded" }, { status: "succeeded" }, { status: "succeeded" }, { status: "failed" },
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

describe("카드 연결 저장소", () => {
  const terms = "2026-12-27";
  const workerSession = session(a, serverKey) + `; set request.jwt.claims = '{"app_metadata":{"finsight_card_worker":true}}'`;
  const memberSession = (user = a) => session(user, serverKey) + "; set request.jwt.claims = '{}'";
  async function connect() {
    await db.exec(memberSession() + `; insert into profiles(user_id,terms_version) values ('${a}','${terms}')
      on conflict(user_id) do update set terms_version = excluded.terms_version`);
    return (await sql<{ id: string }>("select connect_virtual_card($1) as id", [terms]))[0].id;
  }
  const list = () => sql("select * from list_sync_cards(null,$1)", [terms]);
  const events = [{ event_key: "approval:first", occurred_on: "2026-12-01", merchant: "예시 영상 구독", amount_krw: 20000, category: "문화·여가", subscription_kind: "영상" }];
  function apply(id: string, cursor: number, rows = events, status = "active") {
    return sql("select apply_card_collection($1,$2,$3,$4,$5,$6) as saved",
      [id, cursor, cursor + 1, JSON.stringify(rows), status, terms]);
  }
  it("정기 수집은 회원별 동의와 작업 증명을 확인하고 승인·취소의 반복 전송을 한 번씩만 저장한다", async () => {
    const id = await connect();
    await expect(list()).rejects.toMatchObject({ code: "42501" });
    await db.exec(workerSession);
    expect(await list()).toContainEqual({ id });
    const cancel = { ...events[0], event_key: "cancel:first-part", amount_krw: -5000 };
    expect(await apply(id, 0)).toEqual([{ saved: true }]);
    expect(await apply(id, 0)).toEqual([{ saved: false }]);
    await apply(id, 1, [events[0], cancel, cancel]);
    await apply(id, 2, [cancel]);
    expect(await amounts()).toEqual(expect.arrayContaining([{ amount_krw: 20000 }, { amount_krw: -5000 }]));
    expect(await amounts()).toHaveLength(2);
    await db.exec(memberSession());
    expect(await sql("select distinct category, subscription_kind from transactions")).toEqual([{ category: "문화·여가", subscription_kind: "영상" }]);
    await db.exec(memberSession(b));
    expect(await sql("select id from card_connections")).toEqual([]);
    expect(await sql("select disconnect_card($1) as changed", [id])).toEqual([{ changed: false }]);
    await db.exec(memberSession());
    await erase();
  });

  it("한 회원의 카드 연결 두 건은 같은 이벤트 번호를 받아도 서로의 동의·금액에 영향을 주지 않는다", async () => {
    const first = await connect();
    const [{ id: second }] = await sql<{ id: string }>("select connect_virtual_card($1, $2) as id", [terms, "example-transit"]);
    expect(first).not.toBe(second);
    await db.exec(workerSession);
    await apply(first, 0);
    await apply(second, 0);
    expect(await amounts()).toHaveLength(2);
    await db.exec(memberSession());
    await db.query("select disconnect_card($1)", [first]);
    await db.exec(workerSession);
    expect(await list()).toEqual([{ id: second }]);
    expect(await apply(first, 1)).toEqual([{ saved: false }]);
    await db.exec(memberSession());
    await erase();
  });

  it("카드 연결을 다시 동의하면 이전 동의의 저장은 막고 같은 이벤트는 이어서 한 번만 센다", async () => {
    const original = await connect();
    await db.exec(workerSession);
    await apply(original, 0);
    expect(await connect()).toBe(original);
    await db.query("select disconnect_card($1)", [original]);
    const renewed = await connect();
    expect(renewed).not.toBe(original);
    await db.exec(workerSession);
    expect(await apply(original, 1)).toEqual([{ saved: false }]);
    expect(await apply(renewed, 0)).toEqual([{ saved: true }]);
    expect(await amounts()).toEqual([{ amount_krw: 20000 }]);
    await db.exec(memberSession());
    await erase();
  });

  it("정기 수집 서버 증명과 작업 전용 JWT 중 하나만 있으면 카드 조회·저장을 거절한다", async () => {
    const id = await connect();
    for (const credentials of [memberSession(), workerSession + "; set request.headers = '{}'"]) {
      await db.exec(credentials);
      await expect(list()).rejects.toMatchObject({ code: "42501" });
      await expect(apply(id, 0)).rejects.toMatchObject({ code: "42501" });
    }
    await db.exec(memberSession());
    await erase();
  });

  it.each(["disconnect", "expired", "scope", "terms", "deleted", "provider-revoked"])(
    "자동 수집 시작 후 %s 상태가 되면 늦은 저장과 다음 수집을 중단한다", async reason => {
      const id = await connect();
      await db.exec(workerSession);
      expect(await list()).toContainEqual({ id });
      await db.exec(memberSession());
      if (reason === "disconnect") await db.query("select disconnect_card($1)", [id]);
      if (reason === "deleted") await erase();
      if (reason === "terms") await db.exec("update profiles set terms_version='old'");
      if (reason === "scope") {
        await db.exec("reset role");
        await db.query("update card_connections set scope=array['approvals'] where id=$1", [id]);
      }
      if (reason === "expired") {
        await db.exec("reset role");
        await db.query("update card_connections set expires_at=now() where id=$1", [id]);
      }
      await db.exec(workerSession);
      if (reason === "provider-revoked") await apply(id, 0, [], "revoked");
      expect(await apply(id, 0)).toEqual([{ saved: false }]);
      expect(await amounts()).toEqual([]);
      expect(await list()).not.toContainEqual({ id });
      await db.exec(memberSession());
      await erase();
    },
  );
});
