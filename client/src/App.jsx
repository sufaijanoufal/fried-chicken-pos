
import { useState, useEffect } from "react";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import StaffManagement from "./pages/StaffManagement";
import ProductManagement from "./pages/ProductManagement";
import POSLayout from "./components/POSLayout";
import Billing from "./pages/Billing";
import SalesHistory from "./pages/SalesHistory";
import OfferManagement from "./pages/OfferManagement";
import "./css/App.css";
import "./css/layout.css";
import "./css/Dashboard.css";
import { resetUnauthorizedHandler } from "./utils/api";

function getTokenExpiry(token) {
  try {
    const payload = token.split(".")[1];
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(base64);
    const bytes = Uint8Array.from(decoded, (char) => char.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes));

    return typeof claims.exp === "number" ? claims.exp * 1000 : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      const savedUser = localStorage.getItem("pos_user");
      const token = localStorage.getItem("pos_token");

      return savedUser && token ? JSON.parse(savedUser) : null;
    } catch {
      return null;
    }
  });

  const [activePage, setActivePage] = useState(() => {
    try {
      const savedUser = localStorage.getItem("pos_user");
      const token = localStorage.getItem("pos_token");

      if (!savedUser || !token) return "billing";

      const user = JSON.parse(savedUser);
      return user.role === "admin" ? "dashboard" : "billing";
    } catch {
      return "billing";
    }
  });

  const handleLogout = () => {
    localStorage.removeItem("pos_token");
    localStorage.removeItem("pos_user");
    setSession(null);
    setActivePage("billing");
  };

  useEffect(() => {
    const handleSessionExpired = () => {
      handleLogout();
      window.alert("Your session has expired. Please log in again.");
    };

    window.addEventListener("pos:session-expired", handleSessionExpired);

    return () => {
      window.removeEventListener(
        "pos:session-expired",
        handleSessionExpired
      );
    };
  }, []);

 useEffect(() => {
  if (!session) return;

  const token = localStorage.getItem("pos_token");

  if (!token) {
    const timeoutId = setTimeout(() => {
      handleLogout();
    }, 0);

    return () => clearTimeout(timeoutId);
  }

  const expiry = getTokenExpiry(token);

  // If the token has no readable expiry, the backend will enforce it.
  if (expiry === null) return;

  const expireSession = () => {
    handleLogout();
    window.alert("Your session has expired. Please log in again.");
  };

  const remaining = expiry - Date.now();

  if (remaining <= 0) {
    const timeoutId = setTimeout(expireSession, 0);
    return () => clearTimeout(timeoutId);
  }

  const timeoutId = setTimeout(expireSession, remaining);

  return () => clearTimeout(timeoutId);
}, [session]);

  const handleLogin = (data) => {
    resetUnauthorizedHandler();
    localStorage.setItem("pos_token", data.token);
    localStorage.setItem("pos_user", JSON.stringify(data.user));
    setSession(data.user);
    setActivePage(data.user.role === "admin" ? "dashboard" : "billing");
  };

  if (!session) {
    return <Login onLogin={handleLogin} />;
  }

  const pageTitles = {
    dashboard: "Dashboard",
    billing: "Billing",
    products: "Products",
    staff: "Staff Management",
    sales: "Sales History",
    offers: "Offer Management",
  };

  const renderPage = () => {
    switch (activePage) {
      case "dashboard":
        return session.role === "admin" ? (
          <Dashboard session={session} setActivePage={setActivePage} />
        ) : (
          <Billing />
        );

      case "billing":
        return <Billing />;

      case "products":
        return session.role === "admin" ? <ProductManagement /> : <Billing />;

      case "staff":
        return session.role === "admin" ? <StaffManagement /> : <Billing />;

      case "sales":
        return session.role === "admin" ? <SalesHistory /> : <Billing />;

      case "offers":
        return session.role === "admin" ? <OfferManagement /> : <Billing />;

      default:
        return session.role === "admin" ? (
          <Dashboard session={session} setActivePage={setActivePage} />
        ) : (
          <Billing />
        );
    }
  };

  return (
    <POSLayout
      session={session}
      activePage={activePage}
      setActivePage={(page) => {
        if (session.role !== "admin" && page !== "billing") {
          setActivePage("billing");
          return;
        }

        setActivePage(page);
      }}
      onLogout={handleLogout}
      pageTitle={
        session.role !== "admin"
          ? "Billing"
          : pageTitles[activePage] || "Dashboard"
      }
    >
      {renderPage()}
    </POSLayout>
  );
}
