import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { Layout } from "../../components/Layout";
import Header from "../../components/Header";
import CommonInput from "../../components/CommonInput";
import Button from "../../components/Button";
import { Modal } from "../../components/Modal";
import {
  requestPasswordReset,
  sendPasswordResetCode,
  verifyPasswordResetCode,
} from "../../api/auth/passwordReset.api";
import { getPasswordValidationError } from "../../utils/passwordValidation";
import {
  formatResetTime,
  getResetCodeInputState,
  isInvalidResetTokenCode,
  isResetCodeValid,
  isResetEmailValid,
  positiveSeconds,
  remainingSeconds,
  resendCooldownSeconds,
  validResetVerification,
} from "../../utils/passwordReset";

type PendingAction = "send" | "verify" | "reset";
type Verification = { email: string; token: string; expiresAt: number };

const inputClass =
  "!h-12 !min-h-12 !rounded-small !px-3.5 !py-3 placeholder:!text-neutral-gray-3";

const errorCode = (error: unknown): unknown =>
  axios.isAxiosError<{ code?: unknown }>(error)
    ? error.response?.data?.code
    : undefined;

const ResetPasswordPage = () => {
  const navigate = useNavigate();
  const activeRequest = useRef<AbortController | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [codeExpiresAt, setCodeExpiresAt] = useState(0);
  const [resendAt, setResendAt] = useState(0);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [now, setNow] = useState(Date.now);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [emailMessage, setEmailMessage] = useState("");
  const [emailError, setEmailError] = useState(false);
  const [resetError, setResetError] = useState("");
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    const syncTime = () => setNow(Date.now());
    const timer = window.setInterval(syncTime, 1000);
    window.addEventListener("focus", syncTime);
    document.addEventListener("visibilitychange", syncTime);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", syncTime);
      document.removeEventListener("visibilitychange", syncTime);
      activeRequest.current?.abort();
      activeRequest.current = null;
    };
  }, []);

  const codeTime = remainingSeconds(codeExpiresAt, now);
  const resendTime = remainingSeconds(resendAt, now);
  const verified =
    verification !== null &&
    verification.email === email.trim() &&
    verification.expiresAt > now;
  const verificationExpired = verification !== null && !verified;
  const codeExpired = codeExpiresAt > 0 && codeTime === 0 && !verification;
  const passwordError = password ? getPasswordValidationError(password) : null;
  const mismatch = confirmation.length > 0 && password !== confirmation;
  const busy = pending !== null;
  const codeInputState = getResetCodeInputState(code, verified, codeTime, busy);
  const canSubmit =
    !completed &&
    !busy &&
    verified &&
    !!password &&
    !passwordError &&
    !!confirmation &&
    !mismatch;

  // 인증 코드를 포함한 모든 민감값은 컴포넌트 메모리에만 둔다.
  // 동기 lock과 AbortController로 중복 요청/페이지 이탈 응답을 차단한다.
  const run = async (
    action: PendingAction,
    operation: (signal: AbortSignal) => Promise<void>,
  ) => {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setPending(action);
    try {
      await operation(controller.signal);
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setPending(null);
      }
    }
  };

  const changeEmail = (value: string) => {
    setEmail(value);
    setCode("");
    setCodeExpiresAt(0);
    setResendAt(0);
    setVerification(null);
    setPassword("");
    setConfirmation("");
    setEmailMessage("");
    setEmailError(false);
    setResetError("");
  };

  const sendCode = () => {
    if (
      activeRequest.current ||
      completed ||
      !isResetEmailValid(email) ||
      (verification && verification.expiresAt > Date.now()) ||
      resendAt > Date.now()
    )
      return;
    const target = email.trim();
    setVerification(null);
    setPassword("");
    setConfirmation("");
    setCode("");
    setEmailMessage("");
    setEmailError(false);
    setResetError("");
    void run("send", async (signal) => {
      try {
        const data = await sendPasswordResetCode(target, signal);
        if (signal.aborted) return;
        if (
          data.purpose !== "PASSWORD_RESET" ||
          data.email?.trim().toLowerCase() !== target.toLowerCase() ||
          !positiveSeconds(data.expiresInSeconds)
        ) {
          setEmailMessage(
            "인증번호 전송을 확인하지 못했어요. 다시 시도해주세요.",
          );
          setEmailError(true);
          return;
        }
        const receivedAt = Date.now();
        setNow(receivedAt);
        setCodeExpiresAt(receivedAt + data.expiresInSeconds * 1000);
        setResendAt(
          receivedAt +
            (positiveSeconds(data.resendAvailableInSeconds)
              ? data.resendAvailableInSeconds
              : 60) *
              1000,
        );
        setEmailMessage("인증번호 전송을 요청했어요. 이메일을 확인해주세요.");
      } catch (error) {
        if (signal.aborted) return;
        if (
          axios.isAxiosError<{ detail?: unknown }>(error) &&
          error.response?.status === 429
        ) {
          const receivedAt = Date.now();
          setNow(receivedAt);
          setResendAt(
            receivedAt +
              resendCooldownSeconds(error.response.data?.detail) * 1000,
          );
          setEmailMessage("조금 후 인증번호를 다시 요청해주세요.");
        } else {
          setEmailMessage(
            "인증번호 전송을 완료하지 못했어요. 다시 시도해주세요.",
          );
        }
        setEmailError(true);
      }
    });
  };

  const verifyCode = () => {
    if (
      activeRequest.current ||
      completed ||
      codeExpiresAt <= Date.now() ||
      !isResetCodeValid(code) ||
      (verification && verification.expiresAt > Date.now())
    )
      return;
    const target = email.trim();
    setEmailMessage("");
    setEmailError(false);
    void run("verify", async (signal) => {
      try {
        const data = await verifyPasswordResetCode(target, code, signal);
        if (signal.aborted) return;
        if (!validResetVerification(data)) {
          setEmailMessage("인증을 완료하지 못했어요. 다시 인증해주세요.");
          setEmailError(true);
          return;
        }
        const receivedAt = Date.now();
        setNow(receivedAt);
        setVerification({
          email: target,
          token: data.token,
          expiresAt: receivedAt + data.expiresInSeconds * 1000,
        });
        setCodeExpiresAt(0);
        setEmailMessage("인증이 완료되었어요!");
      } catch (error) {
        if (signal.aborted) return;
        if ([7000, 7002, 7003].includes(Number(errorCode(error)))) {
          setCodeExpiresAt(0);
          setCode("");
        }
        setEmailMessage("인증번호가 올바르지 않거나 만료되었어요.");
        setEmailError(true);
      }
    });
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      activeRequest.current ||
      completed ||
      !verification ||
      verification.email !== email.trim() ||
      verification.expiresAt <= Date.now() ||
      getPasswordValidationError(password) ||
      password !== confirmation
    )
      return;
    setResetError("");
    void run("reset", async (signal) => {
      try {
        const result = await requestPasswordReset(
          {
            email: verification.email,
            token: verification.token,
            newPassword: password,
            confirmPassword: confirmation,
          },
          signal,
        );
        if (signal.aborted) return;
        if (result.success !== true) {
          setResetError("비밀번호를 재설정하지 못했어요. 다시 시도해주세요.");
          return;
        }
        setVerification(null);
        setCode("");
        setPassword("");
        setConfirmation("");
        setCompleted(true);
      } catch (error) {
        if (signal.aborted) return;
        if (isInvalidResetTokenCode(errorCode(error))) {
          setVerification(null);
          setCode("");
          setPassword("");
          setConfirmation("");
          setEmailError(true);
          setEmailMessage(
            "인증이 만료되었거나 유효하지 않아요. 다시 인증해주세요.",
          );
        } else {
          setResetError(
            errorCode(error) === 8005
              ? "비밀번호 규칙을 확인해주세요."
              : errorCode(error) === 8004
                ? "비밀번호가 일치하지 않아요."
                : "비밀번호를 재설정하지 못했어요. 다시 시도해주세요.",
          );
        }
      }
    });
  };

  const goToLogin = () => navigate("/login", { replace: true });

  return (
    <Layout>
      <Header pageName="비밀번호 재설정" backTo="/login" />
      <form
        onSubmit={submit}
        className="flex w-full flex-1 flex-col px-8 pb-12 font-[Pretendard]"
        noValidate
      >
        {!completed && (
          <section className="pt-11">
            <h1
              className={`${completed ? "mb-8" : "mb-4"} text-20px leading-7 font-semibold text-neutral-gray-1`}
            >
              이메일을 입력해주세요
            </h1>
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <CommonInput
                    aria-label="이메일"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => changeEmail(e.target.value)}
                    placeholder="retrivr@gmail.com"
                    className={inputClass + " !text-14px"}
                    disabled={verified || busy}
                  />
                </div>
                <Button
                  size="sm"
                  className="!w-[100px] !shrink-0 !rounded-small !font-semibold"
                  onClick={sendCode}
                  disabled={
                    !isResetEmailValid(email) ||
                    verified ||
                    busy ||
                    resendTime > 0
                  }
                >
                  {pending === "send"
                    ? "전송 중..."
                    : codeExpiresAt || verification
                      ? "재전송"
                      : "인증번호 전송"}
                </Button>
              </div>
              <div className="flex items-center gap-1">
                <div className="relative min-w-0 flex-1">
                  <CommonInput
                    aria-label="인증번호"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    {...codeInputState}
                    onChange={(e) =>
                      setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="인증번호 입력"
                    className={inputClass + " !pr-14 !text-14px"}
                  />
                  {codeTime > 0 && !verified && (
                    <span
                      aria-label="인증번호 남은 시간"
                      className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-14px text-secondary-2"
                    >
                      {formatResetTime(codeTime)}
                    </span>
                  )}
                </div>
                <Button
                  size="sm"
                  className="!w-[100px] !shrink-0 !rounded-small !font-semibold"
                  disabled={
                    busy ||
                    verified ||
                    !isResetCodeValid(code) ||
                    codeTime === 0
                  }
                  onClick={verifyCode}
                >
                  {pending === "verify" ? "확인 중..." : "인증번호 확인"}
                </Button>
              </div>
            </div>
            <p
              role="status"
              className={`mt-3 min-h-5 text-14px leading-5 ${emailError || codeExpired || verificationExpired ? "text-red-600" : "text-primary"}`}
            >
              {verified
                ? "인증이 완료되었어요!"
                : verificationExpired
                  ? "인증 시간이 만료되었어요. 다시 인증해주세요."
                  : codeExpired && !emailError
                    ? "인증번호가 만료되었어요. 다시 전송해주세요."
                    : emailMessage}
            </p>
            {!verified && resendTime > 0 && (
              <p className="text-12px leading-4 text-neutral-gray-3">
                {resendTime}초 후 다시 전송할 수 있어요.
              </p>
            )}
          </section>
        )}

        <section className={completed ? "pt-16" : "pt-[46px]"}>
          <h2
            className={`${completed ? "mb-8" : "mb-4"} text-20px leading-7 font-semibold text-neutral-gray-1`}
          >
            비밀번호를 재설정 해주세요
          </h2>
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2.5">
              <label
                htmlFor="reset-password"
                className="flex items-center gap-0.5 text-14px leading-[17px] font-bold text-neutral-gray-1"
              >
                비밀번호 <span className="text-primary">*</span>
              </label>
              <CommonInput
                id="reset-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setResetError("");
                }}
                placeholder="비밀번호 입력"
                className={inputClass}
                disabled={!verified || busy || completed}
                aria-invalid={!!passwordError}
                aria-describedby="reset-password-help"
              />
              {verified && (
                <p
                  id="reset-password-help"
                  className={`text-12px leading-4 ${passwordError ? "text-red-600" : "text-neutral-gray-3"}`}
                >
                  {passwordError ||
                    "영문자, 숫자, 특수문자(!@#$%^&*)를 포함한 8자 이상"}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-2.5">
              <label
                htmlFor="reset-password-confirmation"
                className="flex items-center gap-0.5 text-14px leading-[17px] font-bold text-neutral-gray-1"
              >
                비밀번호 확인 <span className="text-primary">*</span>
              </label>
              <CommonInput
                id="reset-password-confirmation"
                type="password"
                autoComplete="new-password"
                value={confirmation}
                onChange={(e) => {
                  setConfirmation(e.target.value);
                  setResetError("");
                }}
                placeholder="비밀번호 재입력"
                className={inputClass}
                disabled={!verified || busy || completed}
                aria-invalid={mismatch}
              />
              {mismatch && (
                <p role="alert" className="text-12px text-red-600">
                  비밀번호가 일치하지 않아요.
                </p>
              )}
            </div>
          </div>
          {resetError && (
            <p role="alert" className="mt-3 text-14px text-red-600">
              {resetError}
            </p>
          )}
        </section>
        <div className="mt-auto flex w-full justify-center pt-10">
          <Button
            type="submit"
            size="lg"
            disabled={!canSubmit}
            className="!min-h-[50px] !max-w-[338px] shadow-primary"
          >
            {pending === "reset" ? "변경 중..." : "확인"}
          </Button>
        </div>
      </form>
      <Modal
        isOpen={completed}
        onClose={goToLogin}
        showTitle={false}
        showCloseButton={false}
        modalClassName="!max-w-[calc(100vw-64px)] !rounded-[24px] !pt-9 !shadow-16-gray"
        backdropClassName="bg-[#d9d9d9] opacity-[0.43]"
      >
        <div
          className="flex flex-col items-center gap-6"
          role="dialog"
          aria-modal="true"
          aria-label="비밀번호 재설정 완료"
        >
          <div className="flex flex-col items-center gap-2">
            <div className="flex size-[42px] items-center justify-center">
              <img src="/icons/modal-check.svg" width={34} height={34} alt="" />
            </div>
            <p className="text-20px leading-7 font-semibold text-neutral-gray-1">
              비밀번호가 재설정되었어요
            </p>
          </div>
          <Button
            size="lg"
            onClick={goToLogin}
            className="!min-h-12 !max-w-[290px] !rounded-small shadow-primary"
            autoFocus
          >
            로그인 하기
          </Button>
        </div>
      </Modal>
    </Layout>
  );
};

export default ResetPasswordPage;
