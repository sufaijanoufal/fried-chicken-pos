
import { useEffect, useState } from "react";
import { apiFetch } from "../utils/api";
import "../css/Dashboard.css";



const formatCurrency = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function Dashboard({ session, setActivePage }) {
  const [summary, setSummary] = useState({
    totalSales: 0,
    billsToday: 0,
    cashSales: 0,
    cardSales: 0,
    upiSales: 0,
    monthlySales: 0,
    monthlyCashSales: 0,
    monthlyCardSales: 0,
    monthlyUpiSales: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

  const loadSummary = async () => {
  try {
    const data = await apiFetch("/sales/dashboard-summary");

    if (!cancelled) {
      const result = data.data?.summary || {};

      setSummary({
        totalSales: Number(result.totalSales) || 0,
        billsToday: Number(result.billsToday) || 0,
        cashSales: Number(result.cashSales) || 0,
        cardSales: Number(result.cardSales) || 0,
        upiSales: Number(result.upiSales) || 0,
        monthlySales: Number(result.monthlySales) || 0,
        monthlyCashSales: Number(result.monthlyCashSales) || 0,
        monthlyCardSales: Number(result.monthlyCardSales) || 0,
        monthlyUpiSales: Number(result.monthlyUpiSales) || 0,
      });

      setError("");
    }
  } catch (err) {
    if (!cancelled) {
      setError(err.message || "Unable to connect to the server.");
    }
  } finally {
    if (!cancelled) {
      setLoading(false);
    }
  }
};

    loadSummary();

    return () => {
      cancelled = true;
    };
  }, []);

  const dailyStats = [
    {
      title: "Today's Sales",
      value: formatCurrency(summary.totalSales),
      description: "Total completed sales today",
      icon: "₹",
      style: "red-icon",
    },
    {
      title: "Bills Today",
      value: summary.billsToday,
      description: "Completed transactions today",
      icon: "▤",
      style: "gray-icon",
    },
    {
      title: "Cash Sales",
      value: formatCurrency(summary.cashSales),
      description: "Paid in cash today",
      icon: "₹",
      style: "gray-icon",
    },
    {
      title: "Card Sales",
      value: formatCurrency(summary.cardSales),
      description: "Paid by card today",
      icon: "▣",
      style: "gray-icon",
    },
    {
      title: "UPI Sales",
      value: formatCurrency(summary.upiSales),
      description: "Paid by UPI today",
      icon: "↗",
      style: "gray-icon",
    },
  ];

  const monthlyAccountSales =
    summary.monthlyCardSales + summary.monthlyUpiSales;

  const monthlyStats = [
    {
      title: "Monthly Sales",
      value: formatCurrency(summary.monthlySales),
      description: "Total sales this month",
      icon: "₹",
      style: "red-icon",
    },
    {
      title: "Monthly Cash Sales",
      value: formatCurrency(summary.monthlyCashSales),
      description: "Cash payments this month",
      icon: "₹",
      style: "gray-icon",
    },
    {
      title: "Monthly Account Sales",
      value: formatCurrency(monthlyAccountSales),
      description: "Card + UPI this month",
      icon: "▣",
      style: "gray-icon",
    },
  ];

  const renderStats = (stats) =>
    stats.map((stat) => (
      <article className="stat-card" key={stat.title}>
        <div className={`stat-icon ${stat.style}`}>
          {stat.icon}
        </div>
        <div className="stat-details">
          <p>{stat.title}</p>
          <h3>{loading ? "…" : stat.value}</h3>
          <span>{stat.description}</span>
        </div>
      </article>
    ));

  return (
    <div className="dashboard-content">
      <section className="dashboard-welcome">
        <div>
          <span className="role-label">
            {session.role === "admin" ? "ADMINISTRATOR" : "BILLING STAFF"}
          </span>
          <h2>Welcome, {session.name}</h2>
          <p>Here is your sales overview.</p>
        </div>

        <button
          type="button"
          className="primary-button new-bill-button"
          onClick={() => setActivePage("billing")}
        >
          <span aria-hidden="true">＋</span> New Bill
        </button>
      </section>

      {error && (
        <div className="dashboard-error">
          {error}
          <button
            type="button"
            onClick={() => window.location.reload()}
          >
            Retry
          </button>
        </div>
      )}

      <section className="dashboard-summary-section">
        <div className="section-heading">
          <h3>Daily Summary</h3>
          <p>Today's sales and payment breakdown.</p>
        </div>
        <div className="dashboard-stats daily-stats">
          {renderStats(dailyStats)}
        </div>
      </section>

      <section className="dashboard-summary-section">
        <div className="section-heading">
          <h3>Monthly Summary</h3>
          <p>Sales and payment totals for the current month.</p>
        </div>
        <div className="dashboard-stats monthly-stats">
          {renderStats(monthlyStats)}
        </div>
      </section>

      <section className="quick-actions-section">
        <div className="section-heading">
          <h3>Quick Actions</h3>
          <p>Choose what you want to do.</p>
        </div>

        <div className="quick-actions-grid">
          <button
            type="button"
            className="quick-action-card"
            onClick={() => setActivePage("billing")}
          >
            <span className="quick-action-icon red-icon">🛒</span>
            <span className="quick-action-title">Create New Bill</span>
            <span className="quick-action-description">
              Start a customer order
            </span>
          </button>

          {session.role === "admin" && (
            <button
              type="button"
              className="quick-action-card"
              onClick={() => setActivePage("products")}
            >
              <span className="quick-action-icon gray-icon">▣</span>
              <span className="quick-action-title">Manage Products</span>
              <span className="quick-action-description">
                Add products and update prices
              </span>
            </button>
          )}

          {session.role === "admin" && (
            <button
              type="button"
              className="quick-action-card"
              onClick={() => setActivePage("staff")}
            >
              <span className="quick-action-icon gray-icon">♙</span>
              <span className="quick-action-title">Manage Staff</span>
              <span className="quick-action-description">
                Create or disable billing accounts
              </span>
            </button>
          )}

          {session.role === "admin" && (
            <button
              type="button"
              className="quick-action-card"
              onClick={() => setActivePage("sales")}
            >
              <span className="quick-action-icon gray-icon">▤</span>
              <span className="quick-action-title">Sales History</span>
              <span className="quick-action-description">
                Review previous transactions
              </span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
