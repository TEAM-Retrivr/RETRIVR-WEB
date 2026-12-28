export type PlaceResult = {
  name: string;
  organizationId?: number;
};

export const normalizeSearchKeyword = (value: string) =>
  value.trim().normalize("NFC");

// 자동완성에는 이름만 있다. 실제 대여지 검색 결과의 ID를 우선하며,
// 이름이 같은 서로 다른 대여지의 결과는 임의로 합치지 않는다.
export const mergePlaceResults = (
  keyword: string,
  organizations: PlaceResult[],
  suggestions: string[],
): PlaceResult[] => {
  const names = new Set(
    organizations.map(({ name }) => normalizeSearchKeyword(name)),
  );
  const seen = new Set([normalizeSearchKeyword(keyword), ...names]);
  const completion: PlaceResult[] = [];
  for (const name of suggestions) {
    const normalized = normalizeSearchKeyword(name);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    completion.push({ name: normalized });
  }
  return [...completion, ...organizations];
};

export const visiblePlaceResults = (
  keyword: string,
  debouncedKeyword: string,
  organizations: PlaceResult[],
  suggestions: string[],
): PlaceResult[] =>
  keyword && keyword === debouncedKeyword
    ? mergePlaceResults(keyword, organizations, suggestions)
    : [];
