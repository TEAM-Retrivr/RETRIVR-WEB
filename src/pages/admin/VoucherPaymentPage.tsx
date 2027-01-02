import { useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Layout } from "../../components/Layout";
import Header from "../../components/Header";
import ConfirmModal from "../../components/modals/ConfirmModal";
import SubscriptionPaymentMethodSelect from "../../components/membership/SubscriptionPaymentMethodSelect";
import SubscriptionConfirmationNotice from "../../components/membership/SubscriptionConfirmationNotice";
import { useSubscriptionConfirmation } from "../../hooks/useSubscriptionConfirmation";
import type {
  AdminPaymentMethodErrorResponse,
  AdminSubscriptionErrorResponse,
} from "../../api/admin/admin.type";
import {
  useAdminPaymentMethods,
  useAdminMembership,
  useAdminSubscriptionPreview,
  useStartAdminSubscription,
  useUpdateAdminDefaultPaymentMethod,
} from "../../hooks/queries/useAdminQueries";
import {
  getPrimaryPaymentMethodId,
  toActivePaymentMethods,
} from "../../types/paymentMethod";
import {
  parseVoucherBillingCycle,
  toAdminSubscriptionPlan,
  VOUCHER_PAYMENT_PLANS,
} from "../../types/voucherPayment";
import { formatBillingScheduleDay } from "../../utils/couponDisplay";

const SUMMARY_ROWS = [
  { key: "plan", label: "선택 플랜" },
  { key: "amount", label: "예상 금액" },
  { key: "servicePeriod", label: "서비스 제공 기간" },
  { key: "nextBilling", label: "다음 결제 예정일" },
] as const;

const getPaymentMethodErrorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | AdminPaymentMethodErrorResponse
      | AdminSubscriptionErrorResponse
      | undefined;
    if (data?.message) return data.message;
  }
  return fallback;
};

const formatPreviewAmount = (amount: number) =>
  `${amount.toLocaleString("ko-KR")}원`;

const VoucherPaymentPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const plan =
    VOUCHER_PAYMENT_PLANS[parseVoucherBillingCycle(searchParams.get("cycle"))];
  const subscriptionPlan = toAdminSubscriptionPlan(plan.cycle);
  const {
    data: preview,
    isLoading: isPreviewLoading,
    isError: isPreviewError,
  } = useAdminSubscriptionPreview(subscriptionPlan);
  const { data, isLoading, isError } = useAdminPaymentMethods();
  const { mutate: updateDefault, isPending: isUpdatingDefault } =
    useUpdateAdminDefaultPaymentMethod();
  const { mutate: startSubscription, isPending: isStarting } =
    useStartAdminSubscription();
  const confirmation = useSubscriptionConfirmation();
  const startInFlight = useRef(false);
  const { data: membership } = useAdminMembership();
  const hasConfirmedSubscription = membership?.subscribed === true;
  const methods = toActivePaymentMethods(data);
  const primaryId = getPrimaryPaymentMethodId(methods);
  const [preferredSelectedId, setSelectedId] = useState("");
  const selectedId = methods.some((method) => method.id === preferredSelectedId)
    ? preferredSelectedId
    : primaryId || methods[0]?.id || "";
  const [isSelectorOpen, setIsSelectorOpen] = useState(false);
  const [confirmMessage, setConfirmMessage] = useState<string | null>(null);
  const [shouldReturnToMembership, setShouldReturnToMembership] =
    useState(false);

  const previewAmount =
    preview?.immediatePaymentAmount ?? preview?.nextBillingAmount;
  const summaryValues = {
    plan: plan.planLabel,
    amount: previewAmount
      ? formatPreviewAmount(previewAmount)
      : plan.amountLabel,
    servicePeriod: "결제일로부터 31일",
    nextBilling: preview?.nextBillingAt
      ? formatBillingScheduleDay(preview.nextBillingAt)
      : isPreviewLoading
        ? "불러오는 중..."
        : "-",
  };

  const returnPath = `/membership/subscribe?cycle=${plan.cycle}`;

  const handleSelectMethod = (methodId: string) => {
    if (isUpdatingDefault || isStarting || confirmation.isLocked) return;
    setSelectedId(methodId);
    setIsSelectorOpen(false);
    if (methodId === primaryId) return;
    updateDefault(methodId, {
      onError: (error) => {
        setSelectedId(primaryId);
        setConfirmMessage(
          getPaymentMethodErrorMessage(
            error,
            "대표 결제 수단 변경에 실패했습니다. 다시 시도해주세요.",
          ),
        );
      },
    });
  };

  const handleRegisterNew = () => {
    if (isStarting || confirmation.isLocked) return;
    navigate(
      `/membership/payment-methods/register?returnTo=${encodeURIComponent(returnPath)}`,
    );
  };

  const handleStartSubscription = () => {
    if (
      startInFlight.current ||
      confirmation.isLocked ||
      hasConfirmedSubscription ||
      isStarting ||
      isUpdatingDefault
    )
      return;
    if (!selectedId) {
      setShouldReturnToMembership(false);
      setConfirmMessage("결제 수단을 먼저 등록해주세요.");
      return;
    }

    startInFlight.current = true;
    startSubscription(
      {
        plan: toAdminSubscriptionPlan(plan.cycle),
        paymentMethodId: selectedId,
      },
      {
        onSuccess: (result) => {
          if (result.outcome === "pending") {
            setShouldReturnToMembership(false);
            setConfirmMessage(null);
            return;
          }
          if (result.data.status === "PAYMENT_FAILED") {
            setShouldReturnToMembership(false);
            setConfirmMessage(
              "결제에 실패했습니다. 결제 수단을 확인한 뒤 다시 시도해주세요.",
            );
            return;
          }
          setShouldReturnToMembership(true);
          setConfirmMessage(`${plan.planLabel}이 시작되었어요.`);
        },
        onSettled: () => {
          startInFlight.current = false;
        },
        onError: (error) => {
          setShouldReturnToMembership(false);
          setConfirmMessage(
            getPaymentMethodErrorMessage(
              error,
              "구독 시작에 실패했습니다. 다시 시도해주세요.",
            ),
          );
        },
      },
    );
  };

  return (
    <Layout>
      <Header
        name="Retrivr 프로"
        pageName={plan.pageTitle}
        backTo="/membership"
      />

      <div className="relative flex flex-1 flex-col overflow-y-auto no-scrollbar px-8 pb-28 pt-8 font-[Pretendard]">
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-18px font-bold leading-normal text-neutral-gray-1">
              구독 시작하기
            </h2>
            <p className="text-12px font-normal leading-[1.4] text-neutral-gray-3">
              저장된 결제 수단을 관리하고,
              <br />
              대표 결제 수단을 바꿀 수 있습니다.
            </p>
          </div>

          <dl className="flex flex-col gap-[5px]">
            {SUMMARY_ROWS.map((row) => (
              <div
                key={row.key}
                className="flex items-center justify-between gap-3"
              >
                <dt className="text-12px font-normal leading-[1.4] text-neutral-gray-2">
                  {row.label}
                </dt>
                <dd className="text-14px font-semibold leading-5 text-secondary-1">
                  {summaryValues[row.key]}
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-10px font-normal leading-[1.3] text-neutral-gray-3">
            *최초 결제일을 기준으로 31일마다 자동 결제되며 구독이 갱신됩니다.
          </p>
          {isPreviewError ? (
            <p className="text-12px font-normal leading-[1.4] text-red-500">
              결제 정보를 불러오지 못했어요. 잠시 후 다시 시도해주세요.
            </p>
          ) : null}
        </section>

        <div className="mt-8 h-px w-full bg-[#e6eaed]" />

        <section className="mt-6 flex flex-col gap-3">
          <h3 className="text-14px font-semibold leading-5 text-neutral-gray-2">
            구독에 사용할 결제 수단
          </h3>
          {isLoading ? (
            <p className="text-12px font-normal leading-[1.4] text-neutral-gray-3">
              결제 수단을 불러오는 중이에요
            </p>
          ) : isError ? (
            <p className="text-12px font-normal leading-[1.4] text-neutral-gray-3">
              결제 수단을 불러오지 못했어요
            </p>
          ) : (
            <fieldset
              disabled={confirmation.isLocked || isStarting}
              className="min-w-0 disabled:opacity-60"
            >
              <SubscriptionPaymentMethodSelect
                methods={methods}
                primaryId={primaryId}
                selectedId={selectedId}
                isOpen={isSelectorOpen && !confirmation.isLocked && !isStarting}
                onToggle={() => setIsSelectorOpen((prev) => !prev)}
                onSelect={handleSelectMethod}
                onRegisterNew={handleRegisterNew}
              />
            </fieldset>
          )}
          {confirmation.isLocked || confirmation.terminalResult ? (
            <SubscriptionConfirmationNotice {...confirmation} />
          ) : null}
        </section>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 px-8 pb-8">
          <button
            type="button"
            disabled={
              isLoading ||
              isError ||
              isPreviewLoading ||
              isPreviewError ||
              isUpdatingDefault ||
              isStarting ||
              confirmation.isLocked ||
              hasConfirmedSubscription
            }
            onClick={handleStartSubscription}
            className="pointer-events-auto flex h-[50px] w-full items-center justify-center rounded-[12px] bg-primary text-18px font-bold text-neutral-white shadow-primary cursor-pointer disabled:cursor-not-allowed disabled:opacity-60"
          >
            {confirmation.isLocked
              ? "구독 확인 중"
              : hasConfirmedSubscription
                ? "현재 이용 중"
                : plan.ctaLabel}
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmMessage !== null}
        onClose={() => {
          setConfirmMessage(null);
          if (shouldReturnToMembership) {
            navigate("/membership");
          }
        }}
        message={confirmMessage ?? ""}
        confirmText="확인"
      />
    </Layout>
  );
};

export default VoucherPaymentPage;
