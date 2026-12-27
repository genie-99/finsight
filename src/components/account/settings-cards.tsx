import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import type { Quota } from "@/types/dashboard";

type Props = {
  serviceOpen: boolean;
  uploadQuota: Quota;
  insightQuota: Quota | null;
  resetsOn: string;
};

function QuotaRow({ label, quota }: { label: string; quota: Quota }) {
  return (
    <div className="settings-quota">
      <div>
        <span>{label}</span>
        <span>
          {quota.used} / {quota.limit}회 · {Math.max(0, quota.limit - quota.used)}회 남음
        </span>
      </div>
      <progress aria-label={`${label} 사용 횟수`} value={quota.used} max={quota.limit} />
    </div>
  );
}

export function SettingsCards({ serviceOpen, uploadQuota, insightQuota, resetsOn }: Props) {
  return (
    <div className="settings-cards">
      <h1 className="sr-only">설정</h1>
      {!serviceOpen && <p className="settings-notice">지금은 구독 취소, 데이터 삭제, 탈퇴만 할 수 있어요.</p>}
      <Card>
        <h2>계정</h2>
        <dl className="settings-facts">
          <div>
            <dt>로그인</dt>
            <dd>미리보기 계정</dd>
          </div>
          <div>
            <dt>이메일</dt>
            <dd>sample@example.com</dd>
          </div>
        </dl>
        <ButtonLink size="sm" variant="secondary" href="/">
          로그아웃
        </ButtonLink>
      </Card>
      <Card>
        <h2>요금제</h2>
        {insightQuota ? (
          <>
            <dl className="settings-facts">
              <div>
                <dt>요금제</dt>
                <dd>프로 · 월 6,900원 (부가세 포함)</dd>
              </div>
              <div>
                <dt>결제일</dt>
                <dd>{formatDate("2026-12-08")}</dd>
              </div>
              <div>
                <dt>다음 결제일</dt>
                <dd>{formatDate("2027-01-08")}</dd>
              </div>
            </dl>
            <p className="settings-note">
              매달 자동 갱신돼요. 첫 결제 후 7일 안에는 사용했어도 전액 환불받을 수 있어요. 이후 취소하면 남은
              기간까지 쓸 수 있어요.
            </p>
            <Button size="sm" variant="secondary" disabled aria-describedby="settings-preview-note">
              구독 취소
            </Button>
          </>
        ) : (
          <>
            <p>
              무료를 쓰고 있어요. 프로는 월 6,900원(부가세 포함)으로 매달 자동 갱신돼요. 첫 결제 후 7일 안에는
              전액 환불받을 수 있어요.
            </p>
            {serviceOpen && <ButtonLink href="/settings?plan=pro">프로 미리보기</ButtonLink>}
          </>
        )}
      </Card>
      <Card>
        <h2>이번 달 사용</h2>
        <QuotaRow label="명세서 업로드" quota={uploadQuota} />
        {insightQuota && <QuotaRow label="AI 요약" quota={insightQuota} />}
        <p className="settings-note">
          분석과 저장에 성공할 때만 1회로 세요. 실패를 포함한 업로드 시도는 월 10회까지예요.
          {insightQuota && " 요약 시도도 월 10회까지예요."} {formatDate(resetsOn)} 0시(한국 시간)에
          초기화돼요.
        </p>
      </Card>
      <Card>
        <h2>데이터</h2>
        <p>
          카드 내역과 저장된 요약을 모두 지워요. 구독은 따로 취소해야 하고, 이번 달 사용 횟수는 돌아오지
          않아요.
        </p>
        <Button size="sm" variant="secondary" disabled aria-describedby="settings-preview-note">
          데이터 삭제
        </Button>
        <p id="settings-preview-note" className="settings-note">
          미리보기에서는 동작하지 않아요.
        </p>
      </Card>
      <Card>
        <h2>탈퇴</h2>
        <p>구독을 먼저 취소하고 계정과 모든 데이터를 지워요. 탈퇴한 계정은 복구할 수 없어요.</p>
        <Button size="sm" variant="secondary" disabled aria-describedby="settings-preview-note">
          탈퇴하기
        </Button>
      </Card>
    </div>
  );
}
