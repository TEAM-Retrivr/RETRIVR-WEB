import styled from "@emotion/styled";
import { theme } from "../../../../common/styles/theme";
import ButtonBar from "../../../../common/components/buttons/ButtonBar";

const Actions = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 0;
  > button {
    min-width: 0;
    flex: 1 1 0;
    font-weight: ${theme.fontWeight.semibold};
    padding-inline: 12px;
    white-space: nowrap;
  }
  > button:first-of-type:not(:disabled) {
    border-color: ${theme.colors.sky[500]};
    color: ${theme.colors.sky[500]};
  }
  @media (max-width: 350px) {
    > button {
      font-size: 16px;
      padding-inline: 4px;
    }
  }
`;

export const RentalCartActions = ({
  disabled,
  alreadyAdded,
  onAdd,
  onRent,
}: {
  disabled: boolean;
  alreadyAdded: boolean;
  onAdd: () => void;
  onRent: () => void;
}) => (
  <Actions>
    <ButtonBar
      label={alreadyAdded ? "담기 완료" : "장바구니 담기"}
      variant="white"
      disabled={disabled || alreadyAdded}
      onClick={onAdd}
    />
    <ButtonBar label="바로 대여" disabled={disabled} onClick={onRent} />
  </Actions>
);
