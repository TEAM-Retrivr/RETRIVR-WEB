import { useCallback, useRef, useState } from "react";
import styled from "@emotion/styled";
import { theme } from "../../../common/styles/theme";
import { LockerLayout } from "../components/LockerLayout";
import { LockerHeader } from "../components/LockerHeader";
import {
  LockerBorrowerFields,
  type LockerBorrowerValues,
} from "../components/LockerBorrowerFields";
import { LockerActionBar } from "../components/LockerActionBar";
import {
  ApprovalNotice,
  RequestForm,
  SubmitError,
  Summary,
  SummaryArea,
  SummaryDetails,
} from "../components/LockerRequest.styles";
import type { RentalVerificationCredentials } from "../../rent/submit/hooks/useRentalVerification";
import type {
  LockerExtensionCreateRequest,
  LockerExtensionForm,
  LockerExtensionResponse,
} from "../../rental-home/api/extension.api";
import {
  canSubmitExtension,
  extensionRequestBody,
  formatExtensionDate,
} from "../../rental-home/model/locker.extension";
import { lockerErrorMessage } from "../../rental-home/model/locker.errors";
import extensionChevron from "../assets/extension-chevron.svg";
import { canUseLockerMockWrites } from "../../rental-home/api/client";
import { EXTENSION_CREATE_UNAVAILABLE } from "../../rental-home/model/locker.extension";

const Dates = styled(SummaryDetails)`
  div {
    align-items: flex-start;
    justify-content: space-between;
  }
  dt {
    min-width: 40px;
  }
  dd {
    display: block;
    text-align: right;
  }
  .new-date {
    color: ${theme.colors.sky[500]};
  }
`;

const ExtensionNotice = styled(ApprovalNotice)`
  margin: 0;
`;

export const LockerExtensionPage = ({
  placeName,
  form,
  onBack,
  onSubmit,
  onRequested,
}: {
  placeName: string;
  form: LockerExtensionForm;
  onBack: () => void;
  onSubmit: (
    body: LockerExtensionCreateRequest,
  ) => Promise<LockerExtensionResponse>;
  onRequested: (data: LockerExtensionResponse) => void;
}) => {
  const [values, setValues] = useState<LockerBorrowerValues>(() => ({
    name: "",
    additionalInfo: Object.fromEntries(
      form.borrowerFields.map(({ fieldKey }) => [fieldKey, ""]),
    ),
    requestNote: "",
  }));
  const [credentials, setCredentials] =
    useState<RentalVerificationCredentials | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const updateCredentials = useCallback(
    (next: RentalVerificationCredentials | null) => setCredentials(next),
    [],
  );
  const writesEnabled = canUseLockerMockWrites();
  const canSubmit =
    writesEnabled &&
    !busy &&
    !submitted &&
    canSubmitExtension(values, form.borrowerFields, credentials);

  return (
    <LockerLayout scrollable>
      <LockerHeader
        request
        extension
        placeName={placeName}
        onBack={onBack}
        backIcon={extensionChevron}
      />
      <RequestForm
        aria-busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          if (
            !canUseLockerMockWrites() ||
            !canSubmit ||
            !credentials ||
            !("phone" in credentials) ||
            lock.current
          )
            return;
          lock.current = true;
          setBusy(true);
          setError("");
          try {
            const result = await onSubmit(
              extensionRequestBody(values, form.borrowerFields, credentials),
            );
            setSubmitted(true);
            onRequested(result);
          } catch (cause) {
            setError(
              lockerErrorMessage(
                cause,
                "연장 요청에 실패했습니다. 잠시 후 다시 시도해주세요.",
              ),
            );
          } finally {
            lock.current = false;
            setBusy(false);
          }
        }}
      >
        <SummaryArea>
          <Summary aria-label="선택한 사물함 연장 정보">
            <h2>
              {form.zoneName} {form.lockerLabel}
            </h2>
            <Dates>
              <div>
                <dt>기존</dt>
                <dd>
                  {formatExtensionDate(form.startDate)}
                  <br />~ {formatExtensionDate(form.previousDueDate)}
                </dd>
              </div>
              <div>
                <dt>연장 후</dt>
                <dd className="new-date">
                  ~ {formatExtensionDate(form.newDueDate)}
                </dd>
              </div>
            </Dates>
          </Summary>
        </SummaryArea>
        <LockerBorrowerFields
          values={values}
          fields={form.borrowerFields}
          onChange={setValues}
          onVerificationChange={updateCredentials}
          disabled={!writesEnabled || busy || submitted}
        />
        <ExtensionNotice role="status">
          {writesEnabled
            ? "로컬 모의: 관리자 승인 후 연장이 완료됩니다"
            : EXTENSION_CREATE_UNAVAILABLE}
        </ExtensionNotice>
        {error && <SubmitError role="alert">{error}</SubmitError>}
        <LockerActionBar
          submit
          label={busy ? "요청 중" : "연장하기"}
          disabled={!canSubmit}
        />
      </RequestForm>
    </LockerLayout>
  );
};
