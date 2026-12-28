import { useEffect } from "react";
import {
  BrowserRouter as Router,
  Navigate,
  Outlet,
  Routes,
  Route,
  useLocation,
} from "react-router-dom";
import TestPage from "./pages/TestPage";
import { ModalTestPage } from "./pages/ModalTestPage";
import LoginPage from "./pages/admin/LoginPage";
import HomePage from "./pages/admin/HomePage";
import AccountPage from "./pages/admin/AccountPage";
import AccountTermsPage from "./pages/admin/AccountTermsPage";
import AccountPrivacyPage from "./pages/admin/AccountPrivacyPage";
import WithdrawPage from "./pages/admin/WithdrawPage";
import MembershipPage from "./pages/admin/MembershipPage";
import PaymentMethodsPage from "./pages/admin/PaymentMethodsPage";
import PaymentMethodRegisterPage from "./pages/admin/PaymentMethodRegisterPage";
import VoucherListPage from "./pages/admin/VoucherListPage";
import VoucherPaymentPage from "./pages/admin/VoucherPaymentPage";
import ProfileEditPage from "./pages/admin/ProfileEditPage";
import LandingPage from "./pages/LandingPage";
import GuidePage from "./pages/guide/GuidePage";
import { PublicPrivacyPage, PublicTermsPage } from "./pages/LegalDocumentPage";
import RegisterPage from "./pages/admin/RegisterPage";
import TermsConsentPage from "./pages/TermsConsentPage";
import RentalRequestPage from "./pages/admin/RentalRequestPage";
import ItemManagementPage from "./pages/admin/ItemManagementPage";
import ItemRegisterationPage from "./pages/admin/ItemRegisterationPage";
import ItemEditPage from "./pages/admin/ItemEditPage";
import ReturnManagementPage from "./pages/admin/ReturnManagementPage";
import ReturnCheckPage from "./pages/admin/return/ReturnCheckPage";
import ClientHomePage from "./pages/client/ClientHomePage";
import RentalInformationSubmitPage from "./pages/client/RentalInformationSubmitPage";
import RenterSearchPage from "./pages/client/RenterSearchPage";
import RentalConfirmationPage from "./pages/client/RentalConfirmationPage";
import { hasTermsConsent, trackPageView } from "./lib/analytics";
import AdminHomePage from "./features/admin/home/pages/AdminHomePage";
import PlaceSearchPage from "./features/guest/place-search/pages/PlaceSearchPage";
import RentalListingPage from "./features/guest/rent/listing/pages/RentalListingPage";
import RentalCartPage from "./features/guest/rent/cart/pages/RentalCartPage";
import RentalSubmitPage from "./features/guest/rent/submit/pages/RentalSubmitPage";
import RentalHomePage from "./features/guest/rental-home/pages/RentalHomePage";
import { LockerExtensionRoute } from "./features/guest/rental-home/pages/LockerExtensionRoute";

type UserType = "admin" | "client";

const isAuthenticated = () =>
  typeof window !== "undefined" && Boolean(localStorage.getItem("accessToken"));

const RouteChangeTracker = () => {
  const location = useLocation();

  useEffect(() => {
    trackPageView(`${location.pathname}${location.search}`);
  }, [location.pathname, location.search]);

  return null;
};

const TermsGate = () => {
  const location = useLocation();
  const userType: UserType = location.pathname.startsWith("/client")
    ? "client"
    : "admin";

  // client 플로우는 accessToken과 무관하게 client 약관 동의 여부로만 판단.
  if (userType === "client" && hasTermsConsent("client")) return <Outlet />;

  // admin 플로우는 관리자 약관 동의 또는 로그인 세션이 있으면 통과.
  if (userType === "admin" && (hasTermsConsent("admin") || isAuthenticated())) {
    return <Outlet />;
  }

  const nextPath = `${location.pathname}${location.search}`;
  const nextState = location.state;

  return (
    <Navigate
      to="/terms"
      replace
      state={{
        userType,
        nextPath,
        nextState,
      }}
    />
  );
};

const AuthGate = () => {
  const location = useLocation();

  if (isAuthenticated()) return <Outlet />;

  const nextPath = `${location.pathname}${location.search}`;
  return <Navigate to="/login" replace state={{ nextPath }} />;
};

function App() {
  return (
    <Router>
      <RouteChangeTracker />
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/guide" element={<GuidePage />} />
        <Route path="/legal/terms" element={<PublicTermsPage />} />
        <Route path="/legal/privacy" element={<PublicPrivacyPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/terms" element={<TermsConsentPage />} />
        <Route path="/test" element={<TestPage />} />
        <Route path="/modal-test" element={<ModalTestPage />} />
        <Route path="/client-search" element={<RenterSearchPage />} />
        <Route path="/client-home" element={<ClientHomePage />} />
        <Route
          path="/client-rental-confirmation"
          element={<RentalConfirmationPage />}
        />

        {/* Post-terms */}
        <Route element={<TermsGate />}>
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/client-rental-information-submit"
            element={<RentalInformationSubmitPage />}
          />
        </Route>
        {/* Renewal */}
        <Route path="/renewal/place-search" element={<PlaceSearchPage />} />
        <Route path="/renewal/rental-home/" element={<RentalHomePage />} />
        <Route path="/renewal/rental-listing" element={<RentalListingPage />} />
        <Route path="/renewal/rental-cart" element={<RentalCartPage />} />
        <Route path="/renewal/rental-submit" element={<RentalSubmitPage />} />
        <Route
          path="/renewal/locker-extension"
          element={<LockerExtensionRoute />}
        />
        <Route path="/renewal/admin-home" element={<AdminHomePage />} />
        {/* Auth-required */}
        <Route element={<AuthGate />}>
          <Route path="/home" element={<HomePage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/account/terms" element={<AccountTermsPage />} />
          <Route path="/account/privacy" element={<AccountPrivacyPage />} />
          <Route path="/account/withdraw" element={<WithdrawPage />} />
          <Route path="/membership" element={<MembershipPage />} />
          <Route
            path="/membership/payment-methods"
            element={<PaymentMethodsPage />}
          />
          <Route
            path="/membership/payment-methods/register"
            element={<PaymentMethodRegisterPage />}
          />
          <Route path="/membership/vouchers" element={<VoucherListPage />} />
          <Route
            path="/membership/subscribe"
            element={<VoucherPaymentPage />}
          />
          <Route path="/profile" element={<ProfileEditPage />} />
          <Route path="/item-manage" element={<ItemManagementPage />} />
          <Route path="/item-register" element={<ItemRegisterationPage />} />
          <Route path="/item-edit/:itemId" element={<ItemEditPage />} />
          <Route path="/return-manage" element={<ReturnManagementPage />} />
          <Route path="/return-check/:itemId" element={<ReturnCheckPage />} />
          <Route path="/rental-request" element={<RentalRequestPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
