import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { getAccess, getMemberSession, saveAgreements } from "./auth";

const db = vi.hoisted(() => ({
  request: vi.fn(), getUser: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(),
  maybeSingle: vi.fn(), upsert: vi.fn(),
}));
vi.mock("./supabase", () => ({ createRequestClient: db.request }));

const client = { auth: { getUser: db.getUser }, from: db.from };
const currentTerms = "2026-12-08";
function agreements() {
  const form = new FormData();
  for (const id of ["age", "terms", "privacy", "transfer"]) form.set(id, "on");
  form.set("termsVersion", currentTerms);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SERVICE_OPEN", "true");
  db.request.mockResolvedValue(client);
  db.getUser.mockResolvedValue({ data: { user: { id: "signed-in-user" } }, error: null });
  db.from.mockReturnValue({ select: db.select, upsert: db.upsert });
  db.select.mockReturnValue({ eq: db.eq });
  db.eq.mockReturnValue({ maybeSingle: db.maybeSingle });
  db.maybeSingle.mockResolvedValue({ data: { terms_version: currentTerms }, error: null });
  db.upsert.mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllEnvs());

it("공개 전에는 데이터 접근을 중단해도 기존 회원의 설정 세션은 확인한다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  expect(await getAccess()).toEqual({ status: "closed" });
  expect(db.request).not.toHaveBeenCalled();
  expect(await getMemberSession()).toMatchObject({ userId: "signed-in-user" });
  expect(db.from).not.toHaveBeenCalled();
});

it("미연결 mock과 검증된 세션이 없는 요청은 실데이터 권한을 받지 않는다", async () => {
  db.request.mockResolvedValueOnce(null);
  expect(await getAccess()).toEqual({ status: "unconfigured" });
  db.getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
  expect(await getAccess()).toEqual({ status: "anonymous" });
  expect(db.from).not.toHaveBeenCalled();
});

it("Supabase 익명 사용자 세션은 가입 동의나 실거래 접근 권한을 얻지 않는다", async () => {
  db.getUser.mockResolvedValue({ data: { user: { id: "anonymous-user", is_anonymous: true } }, error: null });
  expect(await getAccess()).toEqual({ status: "anonymous" });
  expect(await saveAgreements(agreements())).toBe("anonymous");
  expect(db.from).not.toHaveBeenCalled();
});

it.each([null, { terms_version: "older" }])("누락되거나 이전 버전인 동의는 다시 받는다", async (profile) => {
  db.maybeSingle.mockResolvedValue({ data: profile, error: null });
  expect(await getAccess()).toEqual({ status: "consent" });
});

it("세션 본인의 동의가 최신이면 본인의 클라이언트만 반환한다", async () => {
  expect(await getAccess()).toEqual({ status: "ready", userId: "signed-in-user", client });
  expect(db.from).toHaveBeenCalledWith("profiles");
  expect(db.eq).toHaveBeenCalledWith("user_id", "signed-in-user");
});

it("계정 확인 장애와 프로필 조회 오류를 로그인·동의 누락으로 표시하지 않는다", async () => {
  db.getUser.mockResolvedValueOnce({ data: { user: null }, error: { status: 503 } });
  await expect(getAccess()).rejects.toThrow();
  db.maybeSingle.mockResolvedValue({ data: null, error: { message: "synthetic db error" } });
  await expect(getAccess()).rejects.toThrow();
});

it("공개 전, 세션 만료, 필수 항목 누락, 변경된 약관에서는 동의를 저장하지 않는다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  expect(await saveAgreements(agreements())).toBe("closed");
  expect(db.getUser).not.toHaveBeenCalled();
  vi.stubEnv("SERVICE_OPEN", "true");
  db.getUser.mockResolvedValueOnce({ data: { user: null }, error: null });
  expect(await saveAgreements(agreements())).toBe("anonymous");
  for (const id of ["age", "terms", "privacy", "transfer", "termsVersion"]) {
    const form = agreements();
    form.delete(id);
    expect(await saveAgreements(form)).toBe("invalid");
  }
  const stale = agreements();
  stale.set("termsVersion", "older");
  expect(await saveAgreements(stale)).toBe("invalid");
  expect(db.upsert).not.toHaveBeenCalled();
});

it("클라이언트가 보낸 계정 대신 검증한 사용자에게 네 항목 동의 시각과 버전을 저장한다", async () => {
  const form = agreements();
  form.set("user_id", "unrelated-user");
  expect(await saveAgreements(form)).toBe("saved");
  expect(db.upsert).toHaveBeenCalledWith({
    user_id: "signed-in-user", terms_version: currentTerms, agreed_at: expect.any(String),
  }, { onConflict: "user_id" });
  db.upsert.mockResolvedValue({ error: { message: "synthetic db error" } });
  await expect(saveAgreements(form)).rejects.toThrow();
});
