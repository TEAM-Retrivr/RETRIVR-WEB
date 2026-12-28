import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useOrganizationSearch } from "../../../../hooks/queries/useClientQueries";
import { requestPlaceSuggestions } from "./placeSuggestions.api";
import {
  normalizeSearchKeyword,
  visiblePlaceResults,
} from "./placeSearchResults";

const SEARCH_DELAY_MS = 250;

export const usePlaceSearch = (query: string) => {
  const keyword = normalizeSearchKeyword(query);
  const [debouncedKeyword, setDebouncedKeyword] = useState(keyword);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setDebouncedKeyword(keyword);
    }, SEARCH_DELAY_MS);

    return () => window.clearTimeout(timeout);
  }, [keyword]);

  const isWaitingForInput = keyword !== debouncedKeyword;
  const search = useOrganizationSearch(debouncedKeyword);
  // 빈 검색어에는 요청하지 않으며 입력이 바뀌면 이전 결과/요청을 분리한다.
  const suggestions = useQuery({
    queryKey: [
      "renewalPlaceSuggestions",
      isWaitingForInput ? "" : debouncedKeyword,
    ],
    queryFn: ({ signal }) => requestPlaceSuggestions(debouncedKeyword, signal),
    enabled: Boolean(keyword) && !isWaitingForInput,
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const places = visiblePlaceResults(
    keyword,
    debouncedKeyword,
    search.data?.organizations ?? [],
    suggestions.data ?? [],
  );

  return {
    keyword,
    places,
    isLoading:
      Boolean(keyword) &&
      (isWaitingForInput || search.isLoading || suggestions.isLoading),
    isError:
      Boolean(keyword) && !isWaitingForInput && search.isError && !search.data,
  };
};
