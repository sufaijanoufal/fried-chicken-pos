
import { useCallback, useEffect, useMemo, useState } from "react";
import "../css/SalesHistory.css";
import { apiFetch } from "../utils/api";

export default function SalesHistory() {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [cancellingId, setCancellingId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [searchProduct, setSearchProduct] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
const [pagination, setPagination] = useState({
  page: 1,
  limit: 10,
  totalSales: 0,
  totalPages: 0,
});
const [selectedSale, setSelectedSale] = useState(null);

const ITEMS_PER_PAGE = 10;

  
const loadSales = useCallback(async (page = currentPage) => {
  try {
    setLoading(true);
    setError("");

    const params = new URLSearchParams({
      page: String(page),
      limit: String(ITEMS_PER_PAGE),
    });

    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);

    const data = await apiFetch(`/sales?${params.toString()}`);

    setSales(data.data?.sales || []);
    setPagination(
      data.pagination || {
        page,
        limit: ITEMS_PER_PAGE,
        totalSales: 0,
        totalPages: 0,
      }
    );
  } catch (err) {
    setError(err.message || "Unable to connect to the server.");
  } finally {
    setLoading(false);
  }
}, [currentPage, fromDate, toDate]);

useEffect(() => {
  const timer = setTimeout(() => {
    loadSales();
  }, 0);

  return () => clearTimeout(timer);
}, [loadSales]);


  const cancelSale = async (sale) => {
    const confirmed = window.confirm(
      `Are you sure you want to cancel this bill?\n\n` +
      `Bill date: ${formatDate(sale.createdAt)}\n` +
      `Total: ₹${Number(sale.totalAmount || 0).toFixed(2)}\n\n` +
      `This action will mark the sale as cancelled.`
    );

    if (!confirmed) return;

    try {
      setCancellingId(sale._id);
      setActionError("");
      setActionMessage("");

     const data = await apiFetch(`/sales/${sale._id}/cancel`, {
  method: "PATCH",
});

      // Update the bill locally using the returned sale.
      if (data.data?.sale) {
        setSales((previousSales) =>
          previousSales.map((item) =>
            item._id === sale._id ? data.data.sale : item
          )
        );
      } else {
        await loadSales();
      }

      setActionMessage(data.message || "Sale cancelled successfully.");
    } catch (err) {
      setActionError(err.message || "Unable to cancel this sale.");
    } finally {
      setCancellingId("");
    }
  };

  const getLocalDate = (date) => {
    const d = new Date(date);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  };

 const filteredSales = useMemo(() => {
  const productSearch = searchProduct.trim().toLowerCase();

  if (!productSearch) return sales;

  return sales.filter((sale) =>
    sale.items.some((item) =>
      item.name.toLowerCase().includes(productSearch)
    )
  );
}, [sales, searchProduct]);

const totalPages = pagination.totalPages;
const paginatedSales = filteredSales;
  // Exclude cancelled bills from active sales totals.
  const totalSales = filteredSales.reduce(
    (sum, sale) =>
      sale.status === "cancelled"
        ? sum
        : sum + Number(sale.totalAmount || 0),
    0
  );

  const formatDate = (date) =>
    new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

 const showToday = () => {
  const today = getLocalDate(new Date());
  setFromDate(today);
  setToDate(today);
  setCurrentPage(1);
};

 const clearFilters = () => {
  setSearchProduct("");
  setFromDate("");
  setToDate("");
  setCurrentPage(1);
};

  if (loading) {
    return <div className="sales-state">Loading sales history...</div>;
  }

  if (error) {
    return <div className="sales-state sales-error">{error}</div>;
  }

  return (
    <div className="sales-page">
      <div className="sales-heading">
        <div>
          <h2>Sales History</h2>
          <p>Review transactions and track shop sales.</p>
        </div>

        <button
          type="button"
          className="sales-button"
          onClick={loadSales}
        >
          Refresh
        </button>
      </div>

      {actionError && (
        <div className="sales-error" role="alert">
          {actionError}
        </div>
      )}

      {actionMessage && (
        <div className="sales-success" role="status">
          {actionMessage}
        </div>
      )}

   <div className="sales-summary">
  <div className="sales-summary-card">
    <span>Bills Matching Date Filter</span>
    <strong>{pagination.totalSales}</strong>
  </div>

  <div className="sales-summary-card">
    <span>Active Sales Total (Current Page)</span>
    <strong>
      ₹{totalSales.toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}
    </strong>
    <small>Cancelled bills excluded</small>
  </div>
</div>

      <section className="sales-filters">
        <div className="sales-filter-field">
          <label htmlFor="sales-product">Search product name</label>
          <input
            id="sales-product"
            type="text"
            placeholder="e.g. Fried Chicken"
            value={searchProduct}
            onChange={(e) => {
  setSearchProduct(e.target.value);
  setCurrentPage(1);
}}
          />
        </div>

        <div className="sales-filter-field">
          <label htmlFor="sales-from">From date</label>
          <input
            id="sales-from"
            type="date"
            value={fromDate}
            max={toDate || undefined}
            onChange={(e) => {
  setFromDate(e.target.value);
  setCurrentPage(1);
}}
          />
        </div>

        <div className="sales-filter-field">
          <label htmlFor="sales-to">To date</label>
          <input
            id="sales-to"
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={(e) => {
  setToDate(e.target.value);
  setCurrentPage(1);
}}
          />
        </div>

        <div className="sales-filter-actions">
          <button
            type="button"
            className="sales-button"
            onClick={showToday}
          >
            Today
          </button>

          <button
            type="button"
            className="sales-button sales-button-light"
            onClick={clearFilters}
          >
            Clear
          </button>
        </div>
      </section>

    <div className="sales-results-label">
  Showing {filteredSales.length} bills on this page
  {" · "}
  {pagination.totalSales} bills match the date filter
</div>

      <section className="sales-table-card">
        {filteredSales.length === 0 ? (
          <div className="sales-empty">
            <span>▤</span>
            <strong>No sales found</strong>
            <p>Try another product or date range.</p>
          </div>
        ) : (
          <div className="sales-table-scroll">
            <table className="sales-table">
              <thead>
                <tr>
                  <th>Bill No.</th>
                  <th>Date &amp; Time</th>
                  <th>Staff</th>
                  <th>Products</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th className="sales-amount-cell">Total</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {paginatedSales.map((sale) => {
                  const isCancelled = sale.status === "cancelled";

                  return (
                  <tr key={sale._id}>
  <td>
    <strong>
      {sale.billNumber != null
        ? String(sale.billNumber).padStart(6, "0")
        : "—"}
    </strong>
  </td>

  <td className="sales-date-cell">
    {formatDate(sale.createdAt)}
  </td>

                      <td>
                        <strong>
                          {sale.soldBy?.name ||
                            sale.soldBy?.username ||
                            "Unknown"}
                        </strong>

                        {sale.soldBy?.name && sale.soldBy?.username && (
                          <small className="sales-username">
                            @{sale.soldBy.username}
                          </small>
                        )}
                      </td>

                      <td>
                        <div className="sales-products-list">
                          {sale.items.map((item, index) => (
                            <div key={`${sale._id}-${index}`}>
                              {item.name} <span>× {item.quantity}</span>
                            </div>
                          ))}
                        </div>
                      </td>

                      <td>
                        <span className="sales-payment-badge">
                          {sale.paymentMethod?.toUpperCase() || "—"}
                        </span>
                      </td>

                      <td>
                        <span
                          className={
                            isCancelled
                              ? "sales-status sales-status-cancelled"
                              : "sales-status sales-status-active"
                          }
                        >
                          {isCancelled ? "Cancelled" : "Completed"}
                        </span>
                      </td>

                      <td className="sales-amount-cell">
                        <strong
                          style={{
                            textDecoration: isCancelled
                              ? "line-through"
                              : "none",
                          }}
                        >
                          ₹{Number(sale.totalAmount || 0).toFixed(2)}
                        </strong>
                      </td>

                      <td>
                        {isCancelled ? (
  <span>—</span>
) : (
  (() => {
    const elapsedMs = Date.now() - new Date(sale.createdAt).getTime();
    const canCancel = elapsedMs >= 0 && elapsedMs <= 30 * 60 * 1000;

    return (
      <div>
        <button
          type="button"
          className="sales-cancel-button"
          disabled={!canCancel || Boolean(cancellingId)}
          onClick={() => cancelSale(sale)}
          title={
            canCancel
              ? "Cancel within 30 minutes of billing"
              : "Cancellation window expired"
          }
        >
          {cancellingId === sale._id
            ? "Cancelling..."
            : canCancel
              ? "Cancel"
              : "Expired"}
        </button>
        <button
  type="button"
  onClick={() => setSelectedSale(sale)}
>
  View Bill
</button>
      </div>
    );
  })()
)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
     
{pagination.totalSales > 0 && (
  <div className="sales-pagination">
    <button
      type="button"
      className="sales-button sales-button-light"
      disabled={currentPage <= 1 || loading}
      onClick={() =>
        setCurrentPage((page) => Math.max(1, page - 1))
      }
    >
      Previous
    </button>

    <span>
      Page {currentPage} of {totalPages}
      {" · "}
      {pagination.totalSales} bills
    </span>

    <button
      type="button"
      className="sales-button sales-button-light"
      disabled={currentPage >= totalPages || loading}
      onClick={() =>
        setCurrentPage((page) => Math.min(totalPages, page + 1))
      }
    >
      Next
    </button>
  </div>
)}

{selectedSale && (
  <div className="bill-view-overlay">
    <section className="bill-view-card">
      <div className="bill-view-actions">
        <button
          type="button"
          onClick={() => window.print()}
        >
          Print Bill
        </button>

        <button
          type="button"
          onClick={() => setSelectedSale(null)}
        >
          Close
        </button>
      </div>

      <div className="receipt" id="print-receipt">
        <header className="receipt-header">
          <h2>MFC</h2>
          <h3>FRIED CHICKEN</h3>
          <p>Thank you for visiting!</p>
        </header>

        <div className="receipt-divider" />

        <div className="receipt-details">
          <p>
            <span>Bill No.</span>
            <strong>
              {selectedSale.billNumber != null
                ? String(selectedSale.billNumber).padStart(6, "0")
                : "N/A"}
            </strong>
          </p>

          <p>
            <span>Date</span>
            <span>
              {new Date(selectedSale.createdAt).toLocaleString("en-IN")}
            </span>
          </p>

          <p>
            <span>Payment</span>
            <strong>
              {String(selectedSale.paymentMethod || "cash").toUpperCase()}
            </strong>
          </p>

          <p>
            <span>Status</span>
            <strong>{selectedSale.status || "completed"}</strong>
          </p>
        </div>

        <div className="receipt-divider" />

        <div className="receipt-items">
          <div className="receipt-item receipt-item-heading">
            <span>Item</span>
            <span>Qty</span>
            <span>Amount</span>
          </div>

          {(selectedSale.items || []).map((item, index) => {
            const name =
              item.name ||
              item.productName ||
              item.product?.name ||
              item.product?.productName ||
              "Product";

            const quantity = Number(item.quantity || 0);

            const price = Number(
              item.sellingPrice ??
                item.price ??
                item.unitPrice ??
                item.product?.sellingPrice ??
                0
            );

            const amount = Number(
              item.lineTotal ??
                item.total ??
                item.subtotal ??
                price * quantity
            );

            return (
              <div
                className="receipt-item"
                key={item._id || item.product?._id || index}
              >
                <span className="receipt-item-name">
                  {name}
                  <small>₹{price.toFixed(2)} each</small>
                </span>

                <span>{quantity}</span>
                <strong>₹{amount.toFixed(2)}</strong>
              </div>
            );
          })}
        </div>

        <div className="receipt-divider" />

        <div className="receipt-totals">
          <p>
            <span>Subtotal</span>
            <span>
              ₹{Number(selectedSale.subtotal || 0).toFixed(2)}
            </span>
          </p>

          <p>
            <span>Discount</span>
            <span>
              −₹{Number(selectedSale.discountAmount || 0).toFixed(2)}
            </span>
          </p>

          <p className="receipt-grand-total">
            <strong>TOTAL</strong>
            <strong>
              ₹{Number(selectedSale.totalAmount || 0).toFixed(2)}
            </strong>
          </p>
        </div>

        <div className="receipt-divider" />

        <footer className="receipt-footer">
          <p>Thank you!</p>
          <p>Please visit again.</p>
        </footer>
      </div>
    </section>
  </div>
)}

    </div>
  );
}
