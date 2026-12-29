<div align="center">
  <img src="public/icons/login-logo.svg" alt="Retrivr" width="180" />
  <h1>Retrivr · Frontend</h1>
  <p><strong>리트리버(Retrivr): 손쉬운 물품 대여 관리 플랫폼</strong></p>
  <p>대여자는 회원가입 없이 간편하게 신청하고,<br />관리자는 대여부터 반납까지 필요한 기록을 한곳에서 관리합니다.</p>
  <p><a href="https://www.retrivr.kr/">운영 서비스</a> · <a href="https://www.retrivr.kr/guide">서비스 이용 가이드</a></p>
</div>

---

## 01. 프로젝트 소개

물품 대여를 운영하는 단체는 대여자의 신청을 접수하고, 재고를 확인하며, 대여와 반납 이력을 관리해야 합니다. Retrivr는 수기로 분산된 대여 장부와 반복적인 관리 업무를 웹에서 하나의 흐름으로 연결합니다.

- **대여자**: 대여지와 물품을 찾아 회원가입 없이 대여를 신청합니다.
- **관리자**: 물품과 재고, 대여 요청, 반납 이력을 관리합니다.

이 저장소는 Retrivr의 대여자·관리자 웹 프론트엔드를 담당합니다. 현재 운영 중인 서비스와 별도로 리뉴얼을 진행하고 있습니다.

## 02. 주요 기능

<table>
  <thead>
    <tr><th>대여자</th><th>관리자</th></tr>
  </thead>
  <tbody>
    <tr>
      <td align="center"><img src="public/guide/renter-onboarding.png" alt="대여자 이용 가이드" width="250" /></td>
      <td align="center"><img src="public/guide/admin-onboarding.png" alt="관리자 이용 가이드" width="250" /></td>
    </tr>
    <tr>
      <td>대여지 검색 및 QR·링크 입장<br />대여 가능 물품 확인<br />대여 신청 및 확인</td>
      <td>물품 등록·수정 및 재고 관리<br />대여 요청 승인·거절<br />반납 확인과 대여 이력 관리</td>
    </tr>
  </tbody>
</table>

> 위 이미지는 서비스에서 제공하는 공개 이용 가이드입니다.

**대여 흐름**

`대여지 탐색` → `물품 선택` → `정보 입력 및 신청` → `관리자 승인` → `대여 및 반납`

**운영 지원**: 멤버십 및 결제수단 관리, 연체 안내, 대여·반납 이력 조회 등 관리자 업무에 필요한 기능도 제공하는 화면을 구성합니다.

## 03. 기술 스택

| 영역         | 기술                              | 활용 목적                            |
| ------------ | --------------------------------- | ------------------------------------ |
| UI           | React 19, TypeScript 5            | 컴포넌트 기반 UI와 타입 안전성       |
| Build        | Vite 7                            | 개발 서버, 정적 빌드                 |
| Routing      | React Router 7                    | 대여자·관리자 라우팅 및 접근 제어    |
| Server state | TanStack Query 5                  | API 조회·변경 흐름과 서버 상태 관리  |
| HTTP         | Axios                             | 공통 API 클라이언트와 요청·응답 처리 |
| Styling      | Tailwind CSS 4                    | UI 스타일 및 반응형 레이아웃         |
| Integration  | PortOne Browser SDK, qrcode.react | 결제수단 등록, QR 코드               |
| Quality      | ESLint, Prettier, TypeScript      | 정적 검사와 일관된 코드 스타일       |
| Delivery     | GitHub Actions, Vercel            | 브랜치별 빌드 검사와 웹 배포         |

## 04. 프론트엔드 아키텍처

```mermaid
flowchart TD
    U[대여자 / 관리자] --> R[React Router]
    R --> P[페이지 및 공통 UI 컴포넌트]
    P --> Q[TanStack Query / 커스텀 훅]
    Q --> A[API 모듈 / Axios 클라이언트]
    A --> B[Retrivr Backend API]
    P --> C[PortOne Browser SDK]
```

페이지·UI와 서버 통신의 책임을 분리합니다. 관리자 라우팅에서는 세션 유효성을 확인하고, API 계층에서는 인증 관련 요청과 응답을 처리합니다.

```text
src/
├── api/             # 공통 HTTP 클라이언트, auth / admin / client API 및 타입
├── components/      # 카드·모달·레이아웃 등 재사용 UI
├── constants/       # 공통 상수와 문서 데이터
├── hooks/           # TanStack Query 기반 기능별 훅, 반응형 훅
├── lib/             # PortOne·분석 등 외부 서비스 연결
├── pages/           # 라우트별 화면
│   ├── admin/       # 관리자 인증·물품·대여·반납·멤버십
│   ├── client/      # 대여지 탐색·대여 신청·확인
│   └── guide/       # 서비스 이용 가이드
├── types/           # 공용 타입
├── utils/           # 세션·데이터 변환 등 공통 유틸리티
└── App.tsx          # 앱 라우팅
```

## 05. 기술적 문제 해결

### 관리자 세션 만료 및 복귀 처리

오랫동안 열린 관리자 화면에서 브라우저가 절전 상태와 복귀를 거치면 유효하지 않은 세션으로 화면에 머물 수 있습니다. 세션 유효성 판단을 공통 유틸리티로 분리하고 접근 제어 및 API 요청·응답 처리에 연결했습니다. 세션 무효화 이벤트와 회귀 테스트로 만료 상태를 다루는 흐름을 검증합니다.

- 코드: [`adminSession.ts`](src/utils/adminSession.ts), [`AdminAuthGate.tsx`](src/components/AdminAuthGate.tsx), [`api/core.ts`](src/api/core.ts)
- 변경 기록: [관리자 세션 개선 PR #265](https://github.com/TEAM-Retrivr/RETRIVR-WEB/pull/265)

### 외부 결제 SDK 연동

결제수단 등록 화면에서 PortOne Browser SDK를 통해 결제수단별 등록 흐름을 연결합니다. 외부 SDK 호출과 서비스 API 통신의 책임을 구분하고, 환경별 설정을 사용합니다. 결제 채널 설정과 실제 결제 여부는 각각 별도로 관리·검증합니다.

- 코드: [`portoneBilling.ts`](src/lib/portoneBilling.ts), [`PaymentMethodRegisterPage.tsx`](src/pages/admin/PaymentMethodRegisterPage.tsx)

### SPA 검색 노출 및 운영·개발 환경 구분

클라이언트 렌더링 중심의 웹앱에서 공개 랜딩 페이지를 검색 결과에 정확히 소개할 수 있도록 제목·설명·canonical과 검색용 정적 자산을 구성했습니다. 관리자 및 비공개 경로를 의도치 않게 색인하지 않도록 구분하며, 개발 환경 노출을 방지하는 설정은 별도 브랜치에서 관리합니다.

- 변경 기록: [기본 SEO PR #263](https://github.com/TEAM-Retrivr/RETRIVR-WEB/pull/263), [메타데이터 개선 PR #273](https://github.com/TEAM-Retrivr/RETRIVR-WEB/pull/273)

## 06. 개발 및 운영

- `main`: 운영 버전
- `develop`: 기능 통합 및 검증
- `develop-for-renewal`: 리뉴얼 전용 개발

GitHub Actions에서 PR 및 브랜치 변경 시 의존성을 설치하고 TypeScript·Vite 빌드를 실행합니다. 운영 사이트는 Vercel에서 배포하며, 개발·운영 환경을 구분합니다.

세션 회귀 테스트와 운영 브랜치의 SEO 테스트를 통해 주요 동작을 확인합니다. 기능 변경은 작업 단위의 PR을 통해 검토합니다.

## 07. 리뉴얼 진행 현황

기존 운영 서비스는 유지하면서 리뉴얼 화면과 신규 사용자 흐름을 `develop-for-renewal` 브랜치에서 `/renewal` 경로로 개발하고 있습니다.

| 개발 영역 | 범위                                     |
| --------- | ---------------------------------------- |
| 대여 흐름 | 물품 직접 대여 및 장바구니 화면          |
| 사물함    | 대여 및 연장 화면, 접근 제어             |
| 검증      | 리뉴얼 전용 테스트 및 Mock API 기반 검증 |

리뉴얼 전용 기능은 개발 브랜치 기준이며, 목업 또는 미확정 API에 의존하는 기능을 운영 서비스의 완성 기능으로 간주하지 않습니다.

관련 변경: [사물함 대여 #251](https://github.com/TEAM-Retrivr/RETRIVR-WEB/pull/251) · [장바구니 #260](https://github.com/TEAM-Retrivr/RETRIVR-WEB/pull/260) · [사물함 연장 #261](https://github.com/TEAM-Retrivr/RETRIVR-WEB/pull/261)

## 08. 로컬 실행

Node.js 20.19 이상(또는 22.12 이상)과 npm을 사용합니다.

```bash
npm ci
npm run dev
```

기본 개발 주소: `http://localhost:5173`

환경별 설정은 필요한 경우 `.env.local`에서 관리합니다. 실제 키 값은 공유하지 않습니다.

| 환경 변수                           | 용도                                          |
| ----------------------------------- | --------------------------------------------- |
| `VITE_API_BASE_URL`                 | 개발 API 프록시 대상                          |
| `VITE_GA_ID`                        | 운영 분석용 측정 ID (사용 환경에 한하여 설정) |
| `VITE_GA_TEST_ID`                   | 개발 브랜치의 테스트 분석용 측정 ID           |
| `VITE_PORTONE_STORE_ID`             | PortOne 상점 식별자                           |
| `VITE_PORTONE_CHANNEL_KEY_KAKAOPAY` | 카카오페이 채널 설정                          |
| `VITE_PORTONE_CHANNEL_KEY_KGINICIS` | KG이니시스 채널 설정                          |

> `VITE_` 환경 변수는 클라이언트 번들에 포함될 수 있으므로 서버 비밀키, API Secret, 사용자 인증정보를 넣지 않습니다. 결제 개발은 테스트 채널에서 진행합니다.

```bash
npm run lint
npm run build
npm run preview
```

---

<div align="center">
  <strong>TEAM Retrivr</strong><br />
  물품 대여 관리의 번거로움을 줄이는 웹 서비스
</div>
