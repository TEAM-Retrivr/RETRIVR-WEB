import { isAxiosError } from "axios";
import { useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  requestItemDetail,
  requestItemList,
} from "../../../../../api/client/client.api";
import ButtonBar from "../../../../common/components/buttons/ButtonBar";
import { TitleHeader } from "../../../../common/components/header/TitleHeader";
import { PageLayout } from "../../../../common/layouts/PageLayout";
import {
  getOrganizationId,
  type RentalListingState,
} from "../../listing/types";
import {
  createCartRequestGuard,
  EMPTY_CART,
  getCartTypeCount,
  prepareCartRental,
  type CartEntry,
} from "../model/cart";
import { useRentalCart } from "../model/useRentalCart";
import {
  Card,
  CardTitle,
  Content,
  Details,
  Empty,
  Feedback,
  Footer,
  Header,
  Note,
  Remove,
  Summary,
  Surface,
} from "./RentalCartPage.styles";

const RentalCartPage = () => {
  const location = useLocation();
  const state = location.state as
    | (RentalListingState & { returnPath?: string })
    | null;
  const organizationId = getOrganizationId(state);
  return (
    <ScopedRentalCartPage
      key={`${organizationId}:${location.key}`}
      organizationId={organizationId}
      state={state}
    />
  );
};

const ScopedRentalCartPage = ({
  organizationId,
  state,
}: {
  organizationId: number;
  state: (RentalListingState & { returnPath?: string }) | null;
}) => {
  const navigate = useNavigate();
  const entries = useRentalCart(
    ({ carts }) => carts[organizationId] ?? EMPTY_CART,
  );
  const remove = useRentalCart(({ remove }) => remove);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<{ key: string; message: string } | null>(
    null,
  );
  const requestGuard = useRef(createCartRequestGuard()).current;
  useLayoutEffect(() => () => requestGuard.invalidate(), [requestGuard]);

  const returnPath = state?.returnPath;
  const back = () =>
    organizationId
      ? navigate(
          returnPath && /^\/renewal\/rental-home\/?\?/.test(returnPath)
            ? returnPath
            : "/renewal/rental-listing",
          { state },
        )
      : navigate("/renewal/place-search");
  const rent = async (entry: CartEntry) => {
    if (!organizationId) return;
    const request = requestGuard.begin();
    if (request === null) return;
    setPending(entry.key);
    setError(null);
    try {
      const { item, unit, detail, organizationName } = await prepareCartRental(
        { list: requestItemList, detail: requestItemDetail },
        organizationId,
        entry,
      );
      if (!requestGuard.isCurrent(request)) return;
      navigate("/renewal/rental-submit", {
        state: {
          itemId: item.itemId,
          itemUnitId: unit?.itemUnitId,
          organizationId,
          organizationName,
          guaranteedGoods: item.guaranteedGoods ?? "없음",
          borrowerRequirements: detail.borrowerRequirements ?? [],
          rentalItem: item,
          itemUnitLabel: unit?.label,
          cartEntryKey: entry.key,
        },
      });
    } catch (cause) {
      if (!requestGuard.isCurrent(request)) return;
      setError({
        key: entry.key,
        message:
          cause instanceof Error && !isAxiosError(cause)
            ? cause.message
            : "물품 정보를 확인하지 못했습니다. 다시 시도해주세요.",
      });
    } finally {
      if (requestGuard.finish(request)) setPending(null);
    }
  };

  return (
    <PageLayout>
      <Surface>
        <Header>
          <TitleHeader
            placeName={state?.organizationName}
            pageName="장바구니"
            onClick={back}
          />
        </Header>
        <Content aria-label="대여 장바구니">
          <Summary>
            담은 물품 {getCartTypeCount(entries)}종 ({entries.length}개)
          </Summary>
          <Note>
            물품은 각각 신청할 수 있어요. 장바구니에 담아도 대여가 시작되거나
            재고가 예약되지는 않아요.
          </Note>
          {entries.length === 0 ? (
            <Empty>
              {organizationId
                ? "장바구니에 담은 물품이 없어요."
                : "대여 기관을 먼저 선택해주세요."}
            </Empty>
          ) : (
            entries.map((entry) => (
              <Card key={entry.key}>
                <CardTitle>
                  <div>
                    <h2>{entry.name}</h2>
                    {entry.unitLabel && <p>{entry.unitLabel}</p>}
                  </div>
                  <Remove
                    type="button"
                    disabled={pending !== null}
                    aria-label={`${entry.unitLabel ?? entry.name} 삭제`}
                    onClick={() => {
                      remove(organizationId, entry.key);
                      if (error?.key === entry.key) setError(null);
                    }}
                  >
                    삭제
                  </Remove>
                </CardTitle>
                <Details>
                  <dt>대여 기간</dt>
                  <dd>{entry.rentalDuration}일</dd>
                  <dt>담보 물품</dt>
                  <dd>{entry.guaranteedGoods?.trim() || "없음"}</dd>
                </Details>
                {error?.key === entry.key && (
                  <Feedback role="alert">{error.message}</Feedback>
                )}
                <ButtonBar
                  label={pending === entry.key ? "확인 중" : "대여하기"}
                  disabled={pending !== null}
                  onClick={() => void rent(entry)}
                />
              </Card>
            ))
          )}
        </Content>
        <Footer>
          <ButtonBar
            label={organizationId ? "물품 더 담기" : "대여 기관 선택하기"}
            variant="white"
            onClick={back}
          />
        </Footer>
      </Surface>
    </PageLayout>
  );
};
export default RentalCartPage;
