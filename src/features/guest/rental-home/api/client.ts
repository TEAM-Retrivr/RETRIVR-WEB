import axios from "axios";
import {
  isIsolatedLockerMockDestination,
  isLockerReadMethod,
  LOCKER_MOCK_WRITE_DISABLED_MESSAGE,
} from "./locker-write-policy";

export { LOCKER_MOCK_WRITE_DISABLED_MESSAGE } from "./locker-write-policy";

export const canUseLockerMockWrites = (): boolean =>
  typeof window !== "undefined" &&
  isIsolatedLockerMockDestination(
    import.meta.env?.VITE_RENEWAL_LOCKER_MOCK_API,
    window.location.href,
    import.meta.env?.VITE_API_BASE_URL,
  );

// Renewal 전용. 운영 페이지의 인터셉터/저장된 로그인 토큰을 공유하지 않는다.
// fetch + credentials omit: 동일 출처 로그인 응답의 관리자 refresh 쿠키도
// 대여자 기기에 저장하지 않고 기존 로그인 쿠키를 전송하지 않는다.
export const rentalHomeClient = axios.create({
  baseURL: "",
  adapter: "fetch",
  withCredentials: false,
  headers: { "Content-Type": "application/json" },
});

rentalHomeClient.interceptors.request.use((config) => {
  // 이 앱은 브라우저에서만 실행되며, Node의 API 계약 테스트는 adapter를 모의한다.
  if (
    typeof window !== "undefined" &&
    !isLockerReadMethod(config.method) &&
    !canUseLockerMockWrites()
  )
    throw new Error(LOCKER_MOCK_WRITE_DISABLED_MESSAGE);
  return config;
});
