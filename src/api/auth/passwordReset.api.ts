import { apiClient } from "../core";
import type {
  SendEmailCodeResponse,
  VerifyEmailCodeResponse,
} from "./auth.type";

export const sendPasswordResetCode = async (
  email: string,
  signal: AbortSignal,
): Promise<SendEmailCodeResponse> => {
  const response = await apiClient.post<SendEmailCodeResponse>(
    "/api/public/v1/email/verification",
    { email, purpose: "PASSWORD_RESET" },
    { signal },
  );
  return response.data;
};

export const verifyPasswordResetCode = async (
  email: string,
  code: string,
  signal: AbortSignal,
): Promise<VerifyEmailCodeResponse> => {
  const response = await apiClient.post<VerifyEmailCodeResponse>(
    "/api/public/v1/email/verification/verify",
    { email, code, purpose: "PASSWORD_RESET" },
    { signal },
  );
  return response.data;
};

type PasswordResetRequest = {
  email: string;
  token: string;
  newPassword: string;
  confirmPassword: string;
};

export const requestPasswordReset = async (
  data: PasswordResetRequest,
  signal: AbortSignal,
): Promise<{ success: boolean }> => {
  const response = await apiClient.patch<{ success: boolean }>(
    "/api/admin/v1/auth/password",
    {
      email: data.email,
      purpose: "PASSWORD_RESET",
      token: data.token,
      newPassword: data.newPassword,
      confirmPassword: data.confirmPassword,
    },
    { signal },
  );
  return response.data;
};
