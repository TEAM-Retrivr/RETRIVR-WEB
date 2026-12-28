import { RentalCartActions } from "../../../cart/components/RentalCartActions";
import type { RentalItem } from "../../types";
import ItemDetailCard from "../../components/cards/ItemDetailCard";
import { Content } from "./NonUnitItemBottomSheet.styles";
import { useItemBottomSheetClose } from "../ItemBottomSheet.context";
type Props = {
  item: RentalItem;
  onRent: () => void;
  onAddToCart: () => void;
  alreadyAdded: boolean;
};
const NonUnitItemBottomSheet = ({
  item,
  onRent,
  onAddToCart,
  alreadyAdded,
}: Props) => {
  const closeSheet = useItemBottomSheetClose();
  return (
    <Content>
      <ItemDetailCard item={item} />
      <RentalCartActions
        disabled={!item.isActive || item.availableQuantity <= 0}
        alreadyAdded={alreadyAdded}
        onAdd={() => closeSheet(onAddToCart)}
        onRent={() => closeSheet(onRent)}
      />
    </Content>
  );
};
export default NonUnitItemBottomSheet;
