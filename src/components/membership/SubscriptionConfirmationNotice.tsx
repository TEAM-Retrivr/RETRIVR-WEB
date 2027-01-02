import type {
  SubscriptionConfirmation,
  SubscriptionAction,
} from "../../utils/subscriptionConfirmation";

type Props = {
  marker: SubscriptionConfirmation | null;
  isRefreshing: boolean;
  unidentifiedCancellation?: boolean;
  terminalResult?: {
    action: SubscriptionAction;
    status: "SUCCEEDED" | "FAILED";
  } | null;
  refreshFailed: boolean;
  refresh: () => Promise<void>;
};

const SubscriptionConfirmationNotice = ({
  marker,
  isRefreshing,
  refreshFailed,
  refresh,
  unidentifiedCancellation,
  terminalResult,
}: Props) => {
  const label =
    (terminalResult?.action ?? marker?.action) === "cancel" ? "해지" : "결제";
  if (terminalResult)
    return (
      <div
        role="status"
        aria-live="polite"
        className="rounded-[7.5px] border border-[#e6eaed] bg-neutral-gray-5 px-[18px] py-3 text-14px font-bold text-secondary-1"
      >
        {terminalResult.status === "SUCCEEDED"
          ? `${label} 결과가 확인되었어요.`
          : `${label} 처리에 실패했어요. 이용권 및 결제 상태를 확인해주세요.`}
      </div>
    );
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col gap-3 rounded-[7.5px] border border-[#e6eaed] bg-neutral-gray-5 px-[18px] py-3"
    >
      <div className="flex items-center gap-2">
        <span
          className="size-3 shrink-0 rounded-full border-2 border-primary border-r-transparent motion-safe:animate-spin"
          aria-hidden
        />
        <p className="text-14px font-bold leading-[1.5] text-secondary-1">
          {marker ? `${label} 결과 확인 중` : "요청 상태를 확인할 수 없어요"}
        </p>
      </div>
      <p className="text-12px font-normal leading-[1.5] text-neutral-gray-2">
        {unidentifiedCancellation
          ? "해지 요청의 접수 여부를 아직 확인할 수 없어요. 다시 요청하지 말고 상태를 확인해주세요."
          : marker
            ? `${label} 결과가 아직 확정되지 않았어요. 확인이 끝날 때까지 다시 요청하지 마세요.`
            : "중복 요청을 막기 위해 구독 작업을 잠갔어요."}
        <br />
        확인 상태가 계속 유지된다면 고객센터에 문의해주세요.
      </p>
      {refreshFailed ? (
        <p className="text-12px font-normal text-neutral-gray-3">
          최신 이용권 정보를 불러오지 못했어요. 잠시 후 다시 확인해주세요.
        </p>
      ) : null}
      {
        <button
          type="button"
          disabled={isRefreshing}
          onClick={() => void refresh()}
          className="flex h-9 w-full items-center justify-center rounded-[6px] border border-neutral-gray-4 bg-neutral-white text-12px font-bold text-secondary-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRefreshing ? "확인 중..." : "이용권 상태 다시 확인"}
        </button>
      }
    </div>
  );
};

export default SubscriptionConfirmationNotice;
