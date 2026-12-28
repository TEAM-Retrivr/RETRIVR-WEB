import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IconHeader } from "../../../common/components/header/IconHeader";
import { PageLayout } from "../../../common/layouts/PageLayout";
import clearIcon from "../assets/clear-icon.svg";
import leftArrow from "../assets/left-arrow.svg";
import retrivr from "../assets/retrivr.svg";
import searchIcon from "../assets/search-icon.svg";
import {
  PlaceResultList,
  type PlaceResult,
} from "../components/PlaceResultList";
import { usePlaceSearch } from "../hooks/usePlaceSearch";
import { rentalHomePath } from "../../rental-home/routes";
import {
  ClearButton,
  Heading,
  Intro,
  Mascot,
  SearchBar,
  SearchContent,
  SearchInput,
  SearchMessage,
  SearchSurface,
  SearchToolButton,
} from "./PlaceSearchPage.styles";

// 검색어가 없을 때는 디자인 시안의 추천 기관을 보여준다.
const suggestedPlaces: PlaceResult[] = [
  { name: "건국대학교 학생회관" },
  { name: "건국대학교 도서자치위원회" },
  { name: "건국대학교 공과대학" },
  { name: "건국대학교 예술디자인대학" },
];

const PlaceSearchPage = () => {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [query, setQuery] = useState("");
  const { keyword, places, isLoading, isError } = usePlaceSearch(query);

  const closeSearch = () => {
    inputRef.current?.blur();
    setIsSearching(false);
    setQuery("");
  };

  const selectPlace = (place: PlaceResult) => {
    if (
      Number.isSafeInteger(place.organizationId) &&
      (place.organizationId ?? 0) > 0
    ) {
      navigate(rentalHomePath(new URLSearchParams(), "item", place.name), {
        state: {
          organizationId: place.organizationId,
          organizationName: place.name,
          rentalPlace: { id: place.organizationId, name: place.name },
        },
      });
      return;
    }

    // 자동완성/추천 항목은 ID가 없으므로 검색어로 사용하고 실제 대여지를 선택한다.
    setQuery(place.name);
    setIsSearching(true);
    inputRef.current?.focus();
  };

  return (
    <PageLayout>
      <SearchSurface>
        <Intro
          searching={isSearching}
          inert={isSearching}
          aria-hidden={isSearching}
        >
          <IconHeader onClick={() => navigate("/login")} />
          <Heading>
            대여 기관을
            <br />
            선택해 주세요
          </Heading>
        </Intro>
        <SearchContent searching={isSearching}>
          <SearchBar onClick={() => inputRef.current?.focus()}>
            <SearchToolButton
              type="button"
              searching={isSearching}
              aria-label={isSearching ? "검색 닫기" : "검색 시작"}
              onClick={(event) => {
                event.stopPropagation();
                if (isSearching) closeSearch();
                else inputRef.current?.focus();
              }}
            >
              <img className="search-icon" src={searchIcon} alt="" />
              <img className="back-icon" src={leftArrow} alt="" />
            </SearchToolButton>
            <SearchInput
              ref={inputRef}
              type="search"
              value={query}
              onFocus={() => setIsSearching(true)}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="대여 기관 검색"
              aria-label="대여 기관 검색"
              enterKeyHint="search"
            />
            {isSearching && query && (
              <ClearButton
                type="button"
                aria-label="검색어 지우기"
                onClick={(event) => {
                  event.stopPropagation();
                  setQuery("");
                  inputRef.current?.focus();
                }}
              >
                <img src={clearIcon} alt="" />
              </ClearButton>
            )}
          </SearchBar>
          {!keyword ? (
            <PlaceResultList
              places={suggestedPlaces}
              keyword=""
              onSelect={selectPlace}
            />
          ) : places.length > 0 ? (
            <>
              <PlaceResultList
                places={places}
                keyword={keyword}
                onSelect={selectPlace}
              />
              {isError && (
                <SearchMessage role="alert">
                  대여 기관을 검색하는 중 오류가 발생했습니다.
                </SearchMessage>
              )}
            </>
          ) : isLoading ? (
            <SearchMessage role="status">검색 중...</SearchMessage>
          ) : isError ? (
            <SearchMessage role="alert">
              대여 기관을 검색하는 중 오류가 발생했습니다.
            </SearchMessage>
          ) : (
            <SearchMessage role="status">검색결과가 없습니다</SearchMessage>
          )}
        </SearchContent>
        <Mascot src={retrivr} alt="" />
      </SearchSurface>
    </PageLayout>
  );
};

export default PlaceSearchPage;
