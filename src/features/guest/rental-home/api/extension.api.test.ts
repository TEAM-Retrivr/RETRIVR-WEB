/// <reference types="node" />
import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import {
  canUseLockerMockWrites,
  LOCKER_MOCK_WRITE_DISABLED_MESSAGE,
  rentalHomeClient,
} from "./client";
import {
  approveLockerExtension,
  completeLockerExtensionApproval,
  createLockerExtension,
  getLockerExtensionForm,
  getLockerExtensionStatus,
  type LockerExtensionForm,
  type LockerExtensionResponse,
} from "./extension.api";
import {
  canSubmitExtension,
  extensionRequestBody,
  formatExtensionDate,
  lockerAction,
  matchesExtensionContext,
} from "../model/locker.extension";
import { mapLocker } from "../model/locker.mappers";
import { getRentalType, lockerExtensionPath, rentalHomePath } from "../routes";

const lockerId = "20000000-0000-0000-0000-000000000007";
const extensionId = "40000000-0000-0000-0000-000000000001";
const rentalId = "30000000-0000-0000-0000-000000000001";
const publicId = "public/id&one=1";
const form: LockerExtensionForm = {
  lockerId,
  rentalId,
  zoneName: "4층",
  lockerLabel: "7",
  startDate: "2026-10-05",
  previousDueDate: "2026-10-07",
  newDueDate: "2026-10-14",
  extensionCount: 1,
  maxExtensionCount: 2,
  borrowerFields: [
    { fieldKey: "studentId", label: "학번", required: true, sortOrder: 0 },
  ],
};
const created: LockerExtensionResponse = {
  extensionId,
  rentalPublicId: publicId,
  status: "REQUESTED",
  requestedAt: "2026-10-06T01:00:00Z",
  previousDueDate: form.previousDueDate,
  newDueDate: form.newDueDate,
};
const values = {
  name: " 대여자 ",
  additionalInfo: { studentId: " 202600000 ", unrelated: "x" },
  requestNote: " 요청 ",
};
const credentials = {
  phone: "010-1234-5678",
  tokenId: "phone-id",
  rawToken: "phone-token",
};
// Run this suite without opt-in and again with explicit same-origin loopback
// opt-in (VITE_RENEWAL_LOCKER_MOCK_API=true, VITE_API_BASE_URL=<local origin>).
// No real network: the axios adapter below records every attempted call.
const localOrigin = "http://127.0.0.1:5192";
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const setBrowserOrigin = (origin: string) => {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: new URL(origin) },
  });
};
setBrowserOrigin(localOrigin);
const localOptInAvailable = canUseLockerMockWrites();
const restoreWindow = () => {
  if (originalWindow)
    Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
};
restoreWindow();
beforeEach(() => setBrowserOrigin(localOrigin));
const originalAdapter = rentalHomeClient.defaults.adapter;
const calls: InternalAxiosRequestConfig[] = [];
const mock = (respond: (request: InternalAxiosRequestConfig) => unknown) => {
  calls.length = 0;
  const adapter: AxiosAdapter = async (config) => {
    calls.push(config);
    return {
      data: respond(config),
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    };
  };
  rentalHomeClient.defaults.adapter = adapter;
};
afterEach(() => {
  rentalHomeClient.defaults.adapter = originalAdapter;
  restoreWindow();
});

test("대여 가능과 서버 연장 가능 대여 중 상태만 선택 허용", () => {
  const base = {
    lockerId,
    label: "7",
    rowIndex: 0,
    columnIndex: 0,
    parentId: null,
    extensionAvailable: true,
  };
  assert.equal(
    lockerAction(mapLocker({ ...base, status: "AVAILABLE" })),
    "rent",
  );
  assert.equal(
    lockerAction(mapLocker({ ...base, status: "RENTED" })),
    "extend",
  );
  assert.equal(
    lockerAction(
      mapLocker({ ...base, status: "RENTED", extensionAvailable: false }),
    ),
    null,
  );
  for (const status of ["PENDING", "UNAVAILABLE", "DISABLED"] as const)
    assert.equal(lockerAction(mapLocker({ ...base, status })), null);
});
test("연장 날짜를 타임존 이동 없이 Figma의 요일 표기로 표시", () => {
  assert.equal(formatExtensionDate("2026-10-05"), "2026년 10월 5일(월)");
  assert.equal(formatExtensionDate("2026-10-14"), "2026년 10월 14일(수)");
  assert.equal(formatExtensionDate("2026-02-30"), "날짜 확인 필요");
});
test("연장 폼은 서버 날짜, 연장 횟수, 필수 항목과 요청 사물함 ID를 확인", async () => {
  const controller = new AbortController();
  mock(() => form);
  assert.deepEqual(
    await getLockerExtensionForm(lockerId, controller.signal),
    form,
  );
  assert.equal(
    calls[0].url,
    `/api/public/v1/lockers/${lockerId}/extension-form`,
  );
  assert.equal(calls[0].signal, controller.signal);
  assert.equal(calls[0].headers.get("Authorization"), undefined);
  mock(() => ({ ...form, lockerId: rentalId }));
  await assert.rejects(getLockerExtensionForm(lockerId), /일치하지/);
  mock(() => ({ ...form, extensionCount: 2 }));
  await assert.rejects(getLockerExtensionForm(lockerId), /연장할 수 없는/);
  mock(() => ({ ...form, newDueDate: form.previousDueDate }));
  await assert.rejects(getLockerExtensionForm(lockerId), /연장할 수 없는/);
});
test("필수 입력과 실제 인증 토큰 없이는 연장 신청 불가", () => {
  assert.equal(
    canSubmitExtension(values, form.borrowerFields, credentials),
    true,
  );
  assert.equal(canSubmitExtension(values, form.borrowerFields, null), false);
  assert.equal(
    canSubmitExtension(values, form.borrowerFields, {
      ...credentials,
      rawToken: "",
    }),
    false,
  );
  assert.equal(
    canSubmitExtension(
      { ...values, additionalInfo: {} },
      form.borrowerFields,
      credentials,
    ),
    false,
  );
  assert.equal(
    canSubmitExtension(
      { ...values, requestNote: "가".repeat(31) },
      form.borrowerFields,
      credentials,
    ),
    false,
  );
});
test(
  "연장 제출은 로컬 모의 한정 Swagger borrower 본문만 전송",
  { skip: !localOptInAvailable },
  async () => {
    mock(() => created);
    const body = extensionRequestBody(values, form.borrowerFields, credentials);
    assert.deepEqual(await createLockerExtension(lockerId, body), created);
    assert.equal(calls[0].url, `/api/public/v1/lockers/${lockerId}/extensions`);
    assert.equal(calls[0].method, "post");
    assert.deepEqual(JSON.parse(calls[0].data), {
      borrower: {
        name: "대여자",
        phone: "01012345678",
        additionalInfo: { studentId: "202600000" },
        requestNote: "요청",
        phoneVerificationToken: "phone-token",
      },
    });
    mock(() => ({ ...created, rentalPublicId: "" }));
    await assert.rejects(createLockerExtension(lockerId, body), /요청 결과/);
  },
);
test("상태 조회는 URL을 인코딩하고 다른 연장 요청 응답을 차단", async () => {
  mock(() => created);
  await getLockerExtensionStatus(publicId, extensionId);
  assert.equal(
    calls[0].url,
    `/api/public/v1/locker-rentals/${encodeURIComponent(publicId)}/extensions/latest`,
  );
  mock(() => ({ ...created, extensionId: rentalId }));
  await assert.rejects(
    getLockerExtensionStatus(publicId, extensionId),
    /일치하지/,
  );
  mock(() => ({ ...created, rentalPublicId: "other" }));
  await assert.rejects(
    getLockerExtensionStatus(publicId, extensionId),
    /일치하지/,
  );
});
test(
  "로컬 모의 연장 현장 승인은 로그인/코드 검증 토큰을 분리하고 최신 요청의 일치를 검증",
  { skip: !localOptInAvailable },
  async () => {
    mock((request) => {
      if (request.url?.endsWith("auth/login"))
        return { organizationId: 42, accessToken: "jwt" };
      if (request.url?.endsWith("admin-code/verification"))
        return { rawToken: "code-token" };
      if (request.method === "get") return created;
      return {
        id: extensionId,
        status: "APPROVED",
        processedAt: "2026-10-06T01:10:00Z",
      };
    });
    const result = await completeLockerExtensionApproval(
      publicId,
      extensionId,
      {
        organizationId: 42,
        email: "manager@example.com",
        password: "test-only",
        adminCode: "123456",
        managerName: " 담당자 ",
      },
    );
    assert.equal(result.status, "APPROVED");
    assert.equal(calls.length, 4);
    assert.equal(calls[1].headers.get("Authorization"), "Bearer jwt");
    assert.equal(
      calls[3].url,
      `/api/public/v1/locker-rentals/${encodeURIComponent(publicId)}/extensions/latest/approve`,
    );
    assert.equal(calls[3].headers.get("Authorization"), undefined);
    assert.deepEqual(JSON.parse(calls[3].data), {
      adminNameToApprove: "담당자",
      adminCodeVerificationToken: "code-token",
    });
  },
);
test(
  "로컬 모의에서도 다른 기관 관리자 또는 이미 처리된/다른 최신 연장에는 승인 POST 금지",
  { skip: !localOptInAvailable },
  async () => {
    const input = {
      organizationId: 42,
      email: "manager@example.com",
      password: "test-only",
      adminCode: "123456",
      managerName: "담당자",
    };
    mock(() => ({ organizationId: 99, accessToken: "jwt" }));
    await assert.rejects(
      completeLockerExtensionApproval(publicId, extensionId, input),
      /대여지/,
    );
    assert.equal(calls.length, 1);
    for (const current of [
      { ...created, status: "APPROVED" },
      { ...created, extensionId: rentalId },
    ]) {
      mock((request) => {
        if (request.url?.endsWith("auth/login"))
          return { organizationId: 42, accessToken: "jwt" };
        if (request.url?.endsWith("admin-code/verification"))
          return { rawToken: "code-token" };
        return current;
      });
      await assert.rejects(
        completeLockerExtensionApproval(publicId, extensionId, input),
      );
      assert.equal(calls.length, 3);
      assert.equal(calls[2].method, "get");
    }
    mock(() => ({ id: rentalId, status: "APPROVED" }));
    await assert.rejects(
      approveLockerExtension(publicId, extensionId, {
        adminNameToApprove: "담당자",
        adminCodeVerificationToken: "token",
      }),
      /결과/,
    );
  },
);
test("운영 또는 비일치 로컬 주소에서는 신청과 승인 모두 인증이나 HTTP 이전에 차단", async () => {
  for (const origin of [
    "https://retrivr.kr",
    "https://retrivr-web.vercel.app",
    "http://127.0.0.1:5173",
    "http://localhost:5192",
  ]) {
    setBrowserOrigin(origin);
    assert.equal(canUseLockerMockWrites(), false);
    mock(() => {
      throw new Error("HTTP 호출 금지");
    });
    const body = extensionRequestBody(values, form.borrowerFields, credentials);
    await assert.rejects(createLockerExtension(lockerId, body), {
      message: LOCKER_MOCK_WRITE_DISABLED_MESSAGE,
    });
    await assert.rejects(
      approveLockerExtension(publicId, extensionId, {
        adminNameToApprove: "담당자",
        adminCodeVerificationToken: "token",
      }),
      { message: LOCKER_MOCK_WRITE_DISABLED_MESSAGE },
    );
    await assert.rejects(
      completeLockerExtensionApproval(publicId, extensionId, {
        organizationId: 42,
        email: "manager@example.com",
        password: "test-only",
        adminCode: "123456",
        managerName: "담당자",
      }),
      { message: LOCKER_MOCK_WRITE_DISABLED_MESSAGE },
    );
    assert.equal(calls.length, 0);
  }
});
test(
  "명시적 로컬 모의 환경 설정이 없으면 동일 로컬 주소의 신청/승인도 HTTP 이전에 차단",
  { skip: localOptInAvailable },
  async () => {
    assert.equal(canUseLockerMockWrites(), false);
    mock(() => {
      throw new Error("HTTP 호출 금지");
    });
    await assert.rejects(
      createLockerExtension(
        lockerId,
        extensionRequestBody(values, form.borrowerFields, credentials),
      ),
      { message: LOCKER_MOCK_WRITE_DISABLED_MESSAGE },
    );
    await assert.rejects(
      completeLockerExtensionApproval(publicId, extensionId, {
        organizationId: 42,
        email: "manager@example.com",
        password: "test-only",
        adminCode: "123456",
        managerName: "담당자",
      }),
      { message: LOCKER_MOCK_WRITE_DISABLED_MESSAGE },
    );
    assert.equal(calls.length, 0);
  },
);
test("경로 정규화가 가능한 연장 공개 ID는 HTTP 이전에 차단", async () => {
  mock(() => {
    throw new Error("HTTP 호출 금지");
  });
  for (const invalid of [".", "..", " public-id", "public-id ", ""]) {
    await assert.rejects(
      getLockerExtensionStatus(invalid, extensionId),
      /식별자/,
    );
  }
  assert.equal(calls.length, 0);
});
test("현장 연장 모의 승인은 직접 생성한 기관·구역·사물함·요청 ID 및 화면 기간 맥락이 필요", () => {
  const expected = {
    publicId,
    extensionId,
    organizationId: 42,
    zoneId: rentalId,
    lockerId,
    previousDueDate: form.previousDueDate,
    newDueDate: form.newDueDate,
  };
  assert.equal(matchesExtensionContext(expected, expected), true);
  assert.equal(matchesExtensionContext(null, expected), false);
  for (const mismatch of [
    { organizationId: 43 },
    { extensionId: rentalId },
    { lockerId: rentalId },
    { zoneId: lockerId },
    { newDueDate: "2026-10-15" },
    { publicId: "another" },
  ]) {
    assert.equal(
      matchesExtensionContext({ ...expected, ...mismatch }, expected),
      false,
    );
  }
});
test("연장 경로는 renewal/locker-extension, 대여지명와 두 식별자를 보존 및 홈 복귀 시 제거", () => {
  const params = new URLSearchParams({
    place: "A&B 대여지",
    lockerId,
    publicId,
    extensionId,
    organizationId: "42",
  });
  const url = new URL(lockerExtensionPath(params), "https://example.com");
  assert.equal(url.pathname, "/renewal/locker-extension");
  assert.equal(url.searchParams.get("place"), "A&B 대여지");
  assert.equal(url.searchParams.get("extensionId"), extensionId);
  assert.equal(url.searchParams.get("publicId"), publicId);
  assert.equal(getRentalType(url.searchParams), "locker");
  assert.equal(url.searchParams.has("organizationId"), false);
  const home = new URL(
    rentalHomePath(url.searchParams, "locker"),
    "https://example.com",
  );
  assert.equal(home.searchParams.has("extensionId"), false);
  assert.equal(home.searchParams.has("publicId"), false);
});
