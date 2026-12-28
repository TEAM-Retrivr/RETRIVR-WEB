import { rentalHomeClient } from "../../rental-home/api/client";
import { normalizeSearchKeyword } from "./placeSearchResults";

export const PLACE_SUGGESTION_LIMIT = 5;

export const requestPlaceSuggestions = async (
  keyword: string,
  signal?: AbortSignal,
): Promise<string[]> => {
  const normalized = normalizeSearchKeyword(keyword);
  if (!normalized) return [];
  const { data } = await rentalHomeClient.get<unknown>(
    "/api/public/v1/organizations/search/suggestions",
    { params: { keyword: normalized, size: PLACE_SUGGESTION_LIMIT }, signal },
  );
  if (!Array.isArray(data) || !data.every((name) => typeof name === "string"))
    throw new Error("대여지 자동완성 응답을 확인할 수 없습니다.");
  return data;
};
