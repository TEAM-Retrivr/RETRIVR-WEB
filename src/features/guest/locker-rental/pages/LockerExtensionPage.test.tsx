/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LockerExtensionPage } from "./LockerExtensionPage";
import { LockerRequestPendingPage } from "./LockerRequestPendingPage";
import {
  EXTENSION_APPROVAL_UNAVAILABLE,
  EXTENSION_CREATE_UNAVAILABLE,
} from "../../rental-home/model/locker.extension";
import type { LockerExtensionForm } from "../../rental-home/api/extension.api";

const form: LockerExtensionForm = {
  lockerId: "20000000-0000-0000-0000-000000000007",
  rentalId: "30000000-0000-0000-0000-000000000001",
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

test("운영 연장 화면은 기간과 신청 조건을 표시하되 인증 입력 및 제출을 차단", () => {
  const html = renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <LockerExtensionPage
        placeName="테스트 대여지"
        form={form}
        onBack={() => {}}
        onSubmit={async () => {
          throw new Error("쓰기 금지");
        }}
        onRequested={() => {
          throw new Error("요청 성공 처리 금지");
        }}
      />
    </QueryClientProvider>,
  );
  assert.ok(html.includes(EXTENSION_CREATE_UNAVAILABLE));
  assert.ok(html.includes("2026년 10월 7일(수)"));
  assert.ok(html.includes("2026년 10월 14일(수)"));
  assert.match(html, /<fieldset[^>]*disabled=""/);
  assert.match(html, /<button[^>]*disabled=""[^>]*>연장하기<\/button>/);
});

test("연장 요청 상태의 읽기 전용 모드는 승인 UI 대신 안내 및 홈 복귀를 제공", () => {
  const html = renderToStaticMarkup(
    <LockerRequestPendingPage
      extension
      status="REQUESTED"
      approvalUnavailableMessage={EXTENSION_APPROVAL_UNAVAILABLE}
      onHome={() => {}}
    />,
  );
  assert.ok(html.includes("대여 연장 요청 중"));
  assert.ok(html.includes(EXTENSION_APPROVAL_UNAVAILABLE));
  assert.ok(html.includes("대여 홈으로"));
  assert.ok(!html.includes("현장 승인 (관리자 전용)"));
});
