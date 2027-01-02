import type {
  AdminItemListResponse,
  AdminRentalItemSummaryResponse,
  AdminOverdueRentalListResponse,
  AdminRentalRequestListResponse,
  AdminCreateItemRequest,
  AdminCreateItemResponse,
  AdminApproveRentalResponse,
  AdminRejectRentalResponse,
  AdminActiveRentalsByItemResponse,
  AdminConfirmReturnResponse,
  AdminItemDetailResponse,
  AdminUpdateItemRequest,
  AdminUpdateItemResponse,
  AdminSendOverdueReminderResponse,
  AdminUpdateReturnDueDateRequestBody,
  AdminUpdateReturnDueDateResponse,
  AdminVerifyCodeRequestBody,
  AdminVerifyCodeResponse,
  AdminRentalSearchResponse,
  PublicApproveRentalRequestBody,
  PublicApproveRentalResponse,
  PublicRejectRentalRequestBody,
  PublicRejectRentalResponse,
  AdminCouponLookupResponse,
  AdminCouponMembershipPassListResponse,
  AdminCouponRegistrationResponse,
  AdminMembershipHistoryParams,
  AdminSubscriptionPlan,
  AdminSubscriptionPreviewResponse,
  AdminSubscriptionStartRequest,
  AdminSubscriptionStartResponse,
  AdminSubscriptionPlanChangeRequest,
  AdminSubscriptionPlanChangeResponse,
  AdminSubscriptionCancelResponse,
  AdminMembershipHistoryResponse,
  AdminMembershipResponse,
  AdminPaymentMethodCreateRequest,
  AdminPaymentMethodDeleteResponse,
  AdminPaymentMethodListResponse,
  AdminPaymentMethodResponse,
} from "./admin.type";
import { apiClient } from "../core";
import type { AxiosResponse } from "axios";
import {
  runSubscriptionMutation,
  type SubscriptionMutationResult,
} from "../../utils/subscriptionConfirmation";

// 관리자 물품 목록 조회 (기존 물품 관리 페이지용)
// - 물품 관리 페이지에서 사용하는 기본 아이템 목록 조회
// - cursor: 마지막으로 조회된 itemId (다음 페이지 조회 시 사용)
// - size: 한 번에 가져올 물품 개수
// GET /api/admin/v1/items
export const requestAdminItemList = async (params?: {
  cursor?: number;
  size?: number;
}): Promise<AdminItemListResponse> => {
  const response = await apiClient.get<AdminItemListResponse>(
    "/api/admin/v1/items",
    { params },
  );
  return response.data;
};

// 반납 화면에서의 물품 리스트 조회
// - 반납 관리 페이지 하단 "물품별 관리" 영역에서 사용
// - cursor: 마지막으로 조회된 itemId (다음 페이지 조회 시 사용)
// - size: 한 번에 가져올 아이템 개수
// GET /api/admin/v1/items/rental-summary
export interface AdminRentalItemSummaryListParams {
  cursor?: number; // 마지막 조회된 itemId, 다음 페이지 조회 시에 사용
  size?: number;
}

export const requestAdminRentalItemSummaryList = async (
  params?: AdminRentalItemSummaryListParams,
): Promise<AdminRentalItemSummaryResponse> => {
  const response = await apiClient.get<AdminRentalItemSummaryResponse>(
    "/api/admin/v1/items/rental-summary",
    { params },
  );
  return response.data;
};

// 연체된 물품 리스트 조회
// - 반납 관리 페이지 상단 "반납 연체 확인" 영역에서 사용
// - cursor: 마지막으로 조회된 rentalId (다음 페이지 조회 시 사용)
// - size: 한 번에 가져올 연체 건수
// GET /api/admin/v1/rentals/overdue
export interface AdminOverdueRentalListParams {
  cursor?: number;
  size?: number;
}

export const requestAdminOverdueRentalList = async (
  params?: AdminOverdueRentalListParams,
): Promise<AdminOverdueRentalListResponse> => {
  const response = await apiClient.get<AdminOverdueRentalListResponse>(
    "/api/admin/v1/rentals/overdue",
    { params },
  );
  return response.data;
};

// 대여중인 물품 검색
// - 반납 관리 페이지 상단 검색 영역에서 사용
// - keyword: 검색 키워드 (필수)
// - cursorRentalId, cursorScore: 커서 페이징에 사용 (선택)
// - size: 한 번에 조회할 개수
// GET /api/admin/v1/rentals/search
export interface AdminRentalSearchParams {
  keyword: string;
  cursorRentalId?: number;
  cursorScore?: number;
  size?: number;
}

export const requestAdminRentalSearch = async (
  params: AdminRentalSearchParams,
): Promise<AdminRentalSearchResponse> => {
  const response = await apiClient.get<AdminRentalSearchResponse>(
    "/api/admin/v1/rentals/search",
    { params },
  );
  return response.data;
};

// 대여 요청 목록 조회
// - 관리자 대여 요청 확인 페이지에서 사용
// - cursor: 마지막으로 조회된 rentalId (다음 페이지 조회 시 사용)
// - size: 한 번에 가져올 대여 요청 수
// GET /api/admin/v1/rentals/requests
export interface AdminRentalRequestListParams {
  cursor?: number;
  size?: number;
}

export const requestAdminRentalRequestList = async (
  params?: AdminRentalRequestListParams,
): Promise<AdminRentalRequestListResponse> => {
  const response = await apiClient.get<AdminRentalRequestListResponse>(
    "/api/admin/v1/rentals/requests",
    { params },
  );
  return response.data;
};

// 대여 중인 물품 상세 조회
// - 물품별 관리(반납 처리) 화면에서 사용
// - itemId: 조회할 물품 ID (path)
// - cursor: 마지막 조회된 unitId (다음 페이지 조회 시 사용)
// - size: 한 번에 가져올 unit 개수 (기본값 서버/화면 정책에 따름)
// GET /api/admin/v1/items/{itemId}/rentals/active
export interface AdminActiveRentalsByItemParams {
  cursor?: number;
  size?: number;
}

export const requestAdminActiveRentalsByItem = async ({
  itemId,
  params,
}: {
  itemId: number;
  params?: AdminActiveRentalsByItemParams;
}): Promise<AdminActiveRentalsByItemResponse> => {
  const response = await apiClient.get<AdminActiveRentalsByItemResponse>(
    `/api/admin/v1/items/${itemId}/rentals/active`,
    { params },
  );
  return response.data;
};

// 반납 확인
// - 물품별 관리(반납 처리) 화면에서 사용
// - rentalId: 반납 처리할 대여 ID (path)
// - adminNameToConfirm: 반납 처리 관리자 이름 (body)
// POST /api/admin/v1/rentals/{rentalId}/return
export const confirmAdminReturn = async ({
  rentalId,
  adminNameToConfirm,
}: {
  rentalId: number;
  adminNameToConfirm: string;
  // itemId는 서버로 보내지 않고, 성공 후 캐시 무효화에만 사용합니다.
  // (mutation variables에 함께 포함시켜 훅에서 queryKey를 정확히 invalidate)
  itemId?: number;
}): Promise<AdminConfirmReturnResponse> => {
  const response = await apiClient.post<AdminConfirmReturnResponse>(
    `/api/admin/v1/rentals/${rentalId}/return`,
    { adminNameToConfirm },
  );
  return response.data;
};

// 반납 예정일 수정
// - 물품별 관리(반납 처리) 화면의 "반납일자 수정" 모달에서 사용
// - rentalId: 반납 예정일을 수정할 대여 ID (path)
// - newReturnDueDate: 새 반납 예정일 (body, YYYY-MM-DD)
// PATCH /api/admin/v1/rentals/{rentalId}/due-date
export const updateAdminRentalReturnDueDate = async ({
  rentalId,
  body,
}: {
  rentalId: number;
  body: AdminUpdateReturnDueDateRequestBody;
}): Promise<AdminUpdateReturnDueDateResponse> => {
  const response = await apiClient.patch<AdminUpdateReturnDueDateResponse>(
    `/api/admin/v1/rentals/${rentalId}/due-date`,
    body,
  );
  return response.data;
};

// 연체 알림 메시지 수동 발송
// - 반납 관리 > 연체 확인 카드, 물품별 관리 > 연체 문자 전송 모달에서 사용
// - rentalId: 연체 알림 메시지를 발송할 대여 ID (path)
// POST /api/admin/v1/rentals/{rentalId}/messages/overdue-reminder
export const sendAdminOverdueReminder = async ({
  rentalId,
}: {
  rentalId: number;
}): Promise<AdminSendOverdueReminderResponse> => {
  const response = await apiClient.post<AdminSendOverdueReminderResponse>(
    `/api/admin/v1/rentals/${rentalId}/messages/overdue-reminder`,
  );
  return response.data;
};

// 대여 요청 승인
// POST /api/admin/v1/rentals/{rentalId}/approve
export interface AdminApproveRentalRequestBody {
  adminNameToApprove: string;
}

export const approveAdminRental = async ({
  rentalId,
  adminNameToApprove,
}: {
  rentalId: number;
  adminNameToApprove: string;
}): Promise<AdminApproveRentalResponse> => {
  const response = await apiClient.post<AdminApproveRentalResponse>(
    `/api/admin/v1/rentals/${rentalId}/approve`,
    {
      adminNameToApprove,
    },
  );
  return response.data;
};

// 대여 요청 현장 승인
// POST /api/public/v1/rentals/{rentalId}/approve
export const approvePublicRental = async ({
  rentalId,
  body,
}: {
  rentalId: number;
  body: PublicApproveRentalRequestBody;
}): Promise<PublicApproveRentalResponse> => {
  const response = await apiClient.post<PublicApproveRentalResponse>(
    `/api/public/v1/rentals/${rentalId}/approve`,
    body,
  );
  return response.data;
};

// 대여 요청 현장 거절
// POST /api/public/v1/rentals/{rentalId}/reject
export const rejectPublicRental = async ({
  rentalId,
  body,
}: {
  rentalId: number;
  body: PublicRejectRentalRequestBody;
}): Promise<PublicRejectRentalResponse> => {
  const response = await apiClient.post<PublicRejectRentalResponse>(
    `/api/public/v1/rentals/${rentalId}/reject`,
    body,
  );
  return response.data;
};

// 대여 요청 거절
// POST /api/admin/v1/rentals/{rentalId}/reject
export interface AdminRejectRentalRequestBody {
  adminNameToReject: string;
}

export const rejectAdminRental = async ({
  rentalId,
  adminNameToReject,
}: {
  rentalId: number;
  adminNameToReject: string;
}): Promise<AdminRejectRentalResponse> => {
  const response = await apiClient.post<AdminRejectRentalResponse>(
    `/api/admin/v1/rentals/${rentalId}/reject`,
    {
      adminNameToReject,
    },
  );
  return response.data;
};

// 관리자 코드 검증 (현장 승인용)
// POST /api/public/v1/admin-code/verification
export const verifyAdminCode = async (
  body: AdminVerifyCodeRequestBody,
): Promise<AdminVerifyCodeResponse> => {
  const response = await apiClient.post<AdminVerifyCodeResponse>(
    "/api/public/v1/admin-code/verification",
    body,
  );
  return response.data;
};

// 관리자 코드 검증 (관리자 기능 접근용)
// POST /api/admin/v1/admin-code/verification
export const verifyAdminCodeByAdmin = async (
  body: AdminVerifyCodeRequestBody,
): Promise<AdminVerifyCodeResponse> => {
  const response = await apiClient.post<AdminVerifyCodeResponse>(
    "/api/admin/v1/admin-code/verification",
    body,
  );
  return response.data;
};

// 관리자 물품 등록 (POST)
// - 물품과 대여자 요구 정보(JSONB)를 함께 저장
// - 요청 바디: AdminCreateItemRequest
// - 응답 바디: AdminCreateItemResponse
// POST /api/admin/v1/items
export const createAdminItem = async (
  body: AdminCreateItemRequest,
): Promise<AdminCreateItemResponse> => {
  const response = await apiClient.post<AdminCreateItemResponse>(
    "/api/admin/v1/items",
    body,
  );
  return response.data;
};

// 관리자 물품 상세 조회
// GET /api/admin/v1/items/{itemId}
export const requestAdminItemDetail = async (
  itemId: number,
): Promise<AdminItemDetailResponse> => {
  const response = await apiClient.get<AdminItemDetailResponse>(
    `/api/admin/v1/items/${itemId}`,
  );
  return response.data;
};

// 관리자 물품 수정
// PATCH /api/admin/v1/items/{itemId}
export const updateAdminItem = async ({
  itemId,
  body,
}: {
  itemId: number;
  body: AdminUpdateItemRequest;
}): Promise<AdminUpdateItemResponse> => {
  const response = await apiClient.patch<AdminUpdateItemResponse>(
    `/api/admin/v1/items/${itemId}`,
    body,
  );
  return response.data;
};

// 장부 엑셀 다운로드
// GET /api/admin/v1/ledgers/excel
// - Blob(.xlsx)과 응답 헤더(Content-Disposition)를 함께 사용하기 위해 전체 응답 반환
export const requestAdminLedgerExcelDownload =
  async (): Promise<AxiosResponse<Blob>> => {
    return apiClient.get("/api/admin/v1/ledgers/excel", {
      responseType: "blob",
      headers: {
        Accept:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      },
    });
  };

// 쿠폰 조회
// - 쿠폰 코드로 존재 여부·사용 여부·혜택 정보를 조회
// - couponCode: 사용자가 입력한 쿠폰 코드 (path)
// GET /api/admin/v1/coupons/{couponCode}
export const requestAdminCoupon = async (
  couponCode: string,
): Promise<AdminCouponLookupResponse> => {
  const response = await apiClient.get<AdminCouponLookupResponse>(
    `/api/admin/v1/coupons/${encodeURIComponent(couponCode)}`,
  );
  return response.data;
};

// 쿠폰 등록
// - 조회 API에서 받은 couponId로 이용권 등록
// - couponId: 쿠폰 ID (path), body 없음
// POST /api/admin/v1/coupons/{couponId}/registrations
export const registerAdminCoupon = async ({
  couponId,
}: {
  couponId: string;
}): Promise<AdminCouponRegistrationResponse> => {
  const response = await apiClient.post<AdminCouponRegistrationResponse>(
    `/api/admin/v1/coupons/${encodeURIComponent(couponId)}/registrations`,
  );
  return response.data;
};

// 쿠폰 이용권 목록 조회
// - 현재 사용 중·대기 중인 쿠폰 이용권
// GET /api/admin/v1/memberships/coupons
export const requestAdminCouponMemberships =
  async (): Promise<AdminCouponMembershipPassListResponse> => {
    const response = await apiClient.get<AdminCouponMembershipPassListResponse>(
      "/api/admin/v1/memberships/coupons",
    );
    return response.data;
  };

// 이용권 및 결제 내역 조회
// GET /api/admin/v1/memberships/history
export const requestAdminMembershipHistory = async (
  params?: AdminMembershipHistoryParams,
): Promise<AdminMembershipHistoryResponse> => {
  const response = await apiClient.get<AdminMembershipHistoryResponse>(
    "/api/admin/v1/memberships/history",
    { params },
  );
  return response.data;
};

// 구독 시작 전 결제 정보 조회
// GET /api/admin/v1/subscriptions/preview
export const requestAdminSubscriptionPreview = async (
  plan: AdminSubscriptionPlan,
): Promise<AdminSubscriptionPreviewResponse> => {
  const response = await apiClient.get<AdminSubscriptionPreviewResponse>(
    "/api/admin/v1/subscriptions/preview",
    { params: { plan } },
  );
  return response.data;
};

// 구독 시작
// POST /api/admin/v1/subscriptions
export const startAdminSubscription = async (
  body: AdminSubscriptionStartRequest,
): Promise<SubscriptionMutationResult<AdminSubscriptionStartResponse>> =>
  runSubscriptionMutation(
    "start",
    body.plan,
    () =>
      apiClient.post<AdminSubscriptionStartResponse>(
        "/api/admin/v1/subscriptions",
        body,
      ),
    requestAdminMembership,
  );

// 구독 플랜 변경
// PATCH /api/admin/v1/subscriptions/plans
export const changeAdminSubscriptionPlan = async (
  body: AdminSubscriptionPlanChangeRequest,
): Promise<AdminSubscriptionPlanChangeResponse> => {
  const response = await apiClient.patch<AdminSubscriptionPlanChangeResponse>(
    "/api/admin/v1/subscriptions/plans",
    body,
  );
  return response.data;
};

// 구독 해지
// PATCH /api/admin/v1/subscriptions/me/cancel
export const cancelAdminSubscription = async (): Promise<
  SubscriptionMutationResult<AdminSubscriptionCancelResponse>
> =>
  runSubscriptionMutation(
    "cancel",
    undefined,
    () =>
      apiClient.patch<AdminSubscriptionCancelResponse>(
        "/api/admin/v1/subscriptions/me/cancel",
      ),
    requestAdminMembership,
  );

// 현재 멤버십 상태 조회
// - 이용권 목록(쿠폰/구독) 화면에서 현재 이용권 정보를 표시
// GET /api/admin/v1/memberships/current
export const requestAdminMembership =
  async (): Promise<AdminMembershipResponse> => {
    const response = await apiClient.get<AdminMembershipResponse>(
      "/api/admin/v1/memberships/current",
    );
    return response.data;
  };

// 결제수단 목록 조회
// GET /api/admin/v1/payment-methods
export const requestAdminPaymentMethods =
  async (): Promise<AdminPaymentMethodListResponse> => {
    const response = await apiClient.get<AdminPaymentMethodListResponse>(
      "/api/admin/v1/payment-methods",
    );
    return response.data;
  };

// 결제수단 추가
// POST /api/admin/v1/payment-methods
export const createAdminPaymentMethod = async (
  body: AdminPaymentMethodCreateRequest,
): Promise<AdminPaymentMethodResponse> => {
  const response = await apiClient.post<AdminPaymentMethodResponse>(
    "/api/admin/v1/payment-methods",
    body,
  );
  return response.data;
};

// 기본 결제수단 변경
// PATCH /api/admin/v1/payment-methods/{paymentMethodId}/default
export const updateAdminDefaultPaymentMethod = async ({
  paymentMethodId,
}: {
  paymentMethodId: string;
}): Promise<AdminPaymentMethodResponse> => {
  const response = await apiClient.patch<AdminPaymentMethodResponse>(
    `/api/admin/v1/payment-methods/${encodeURIComponent(paymentMethodId)}/default`,
  );
  return response.data;
};

// 결제수단 단건 조회
// GET /api/admin/v1/payment-methods/{paymentMethodId}
export const requestAdminPaymentMethod = async (
  paymentMethodId: string,
): Promise<AdminPaymentMethodResponse> => {
  const response = await apiClient.get<AdminPaymentMethodResponse>(
    `/api/admin/v1/payment-methods/${encodeURIComponent(paymentMethodId)}`,
  );
  return response.data;
};

// 결제수단 삭제
// DELETE /api/admin/v1/payment-methods/{paymentMethodId}
export const deleteAdminPaymentMethod = async ({
  paymentMethodId,
}: {
  paymentMethodId: string;
}): Promise<AdminPaymentMethodDeleteResponse> => {
  const response = await apiClient.delete<AdminPaymentMethodDeleteResponse>(
    `/api/admin/v1/payment-methods/${encodeURIComponent(paymentMethodId)}`,
  );
  return response.data;
};
