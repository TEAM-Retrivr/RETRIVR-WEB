import styled from "@emotion/styled";
import { theme } from "../../../../common/styles/theme";
import backdrop from "../assets/cart-backdrop.svg";
import panel from "../assets/cart-panel.svg";
import basket from "../assets/cart-basket.svg";
import wheel from "../assets/cart-wheel.svg";
import badge from "../assets/cart-count.svg";

const Button = styled.button`
  position: absolute;
  top: 8px;
  right: 20px;
  width: 128px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: 14px;
  background: transparent;
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid ${theme.colors.sky[700]};
    outline-offset: 2px;
  }
  img {
    position: absolute;
    display: block;
    pointer-events: none;
    max-width: none;
  }
`;
const Backdrop = styled.img`
  left: 0;
  top: 0;
`;
const Panel = styled.img`
  left: 0.5px;
  top: 3.5px;
`;
const Basket = styled.img`
  left: 11.6px;
  top: 15.3px;
`;
const Wheel = styled.img<{ $right?: boolean }>`
  left: ${({ $right }) => ($right ? 24.7 : 17.1)}px;
  top: 28.6px;
`;
const Badge = styled.img`
  left: 90px;
  top: 11px;
`;
const Label = styled.span`
  position: absolute;
  left: 36px;
  top: 13px;
  color: #34465e;
  font:
    700 14px/17px Inter,
    ${theme.fontFamily.primary};
  white-space: nowrap;
`;
const Count = styled.span`
  position: absolute;
  left: 90px;
  top: 14px;
  width: 29px;
  text-align: center;
  color: #335d9e;
  font:
    700 12px/15px Inter,
    ${theme.fontFamily.primary};
  white-space: nowrap;
`;

export const CartEntryButton = ({
  count,
  onClick,
}: {
  count: number;
  onClick: () => void;
}) => (
  <Button type="button" aria-label={`장바구니 ${count}종`} onClick={onClick}>
    <Backdrop src={backdrop} alt="" />
    <Panel src={panel} alt="" />
    <Basket src={basket} alt="" />
    <Wheel src={wheel} alt="" />
    <Wheel $right src={wheel} alt="" />
    <Badge src={badge} alt="" />
    <Label>장바구니</Label>
    <Count>{count > 99 ? "99+" : `${count}종`}</Count>
  </Button>
);
