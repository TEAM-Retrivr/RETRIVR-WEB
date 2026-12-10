import { useId, useState } from "react";
import {
  clientAnalyticsIsAvailable,
  hasAnalyticsConsent,
  setClientAnalyticsConsent,
} from "../lib/analytics";

const ClientAnalyticsPreference = () => {
  const descriptionId = useId();
  const [allowed, setAllowed] = useState(() => hasAnalyticsConsent("client"));
  if (!clientAnalyticsIsAvailable()) return null;

  return (
    <div className="rounded-lg bg-neutral-gray-6 p-3 text-12px text-neutral-gray-1">
      <label className="flex cursor-pointer items-center gap-2 font-bold">
        <input
          type="checkbox"
          aria-describedby={descriptionId}
          checked={allowed}
          onChange={(event) => {
            const next = event.target.checked;
            setClientAnalyticsConsent(next);
            setAllowed(next);
          }}
        />
        서비스 이용 통계 수집에 동의 (선택)
      </label>
      <p id={descriptionId} className="mt-1 leading-relaxed">
        서비스 개선을 위해 Google 애널리틱스(GA4)에 방문 화면, 대여지 ID,
        대여 요청 접수 여부를 전송합니다. GA4는 쿠키로 브라우저를 구분합니다.
        동의하지 않아도 대여할 수 있고, 개인정보 처리방침에서 선택을 바꿀 수
        있습니다.{" "}
        <a
          href="https://policies.google.com/technologies/partner-sites?hl=ko"
          target="_blank"
          rel="noreferrer"
          className="underline"
        >
          Google의 정보 처리 안내
        </a>
      </p>
    </div>
  );
};

export default ClientAnalyticsPreference;
