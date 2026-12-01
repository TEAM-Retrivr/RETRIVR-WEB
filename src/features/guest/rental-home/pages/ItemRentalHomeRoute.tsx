import { useNavigate, useSearchParams } from "react-router-dom";
import RentalListingPage from "../../rent/listing/pages/RentalListingPage";
import { useRentalPlace } from "../model/rental-place.context";
import { rentalHomePath } from "../routes";

// 이름 기반 주소에서 해석한 대여지로 최신 물품 목록과 바텀시트를 연결한다.
export const ItemRentalHomeRoute = () => {
  const { place, navigationState } = useRentalPlace();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  return (
    <RentalListingPage
      selectedOrganization={{
        ...navigationState,
        organizationId: place.id,
        organizationName: place.name,
      }}
      onSelectLockers={() =>
        navigate(rentalHomePath(params, "locker"), { state: navigationState })
      }
    />
  );
};
