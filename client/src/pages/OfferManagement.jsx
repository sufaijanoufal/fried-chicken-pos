
import { useEffect, useState } from "react";
import { apiFetch } from "../utils/api";

const initialForm = {
  name: "",
  type: "product_discount",
  product: "",
  comboItems: [
    { product: "", quantity: "1" },
    { product: "", quantity: "1" },
  ],
  discountValue: "",
  minimumQuantity: "",
  bundlePrice: "",
  startDate: "",
  endDate: "",
  isActive: true,

};

const offerTypes = [
  { value: "product_discount", label: "Product Discount (₹ per item)" },
  { value: "percentage_discount", label: "Product Percentage Discount (%)" },
  { value: "quantity_price", label: "Quantity Combo Price (₹)" },
  { value: "combo_offer", label: "Combo Offer (Multiple Products)" },
];

const inputStyle = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  padding: 10,
  marginTop: 6,
};

const labelStyle = {
  display: "block",
  fontWeight: 500,
};

const buttonStyle = {
  padding: "10px 16px",
  cursor: "pointer",
};

const formatDateForInput = (date) => {
  if (!date) return "";

  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return "";

  const localDate = new Date(
    parsed.getTime() - parsed.getTimezoneOffset() * 60000
  );

  return localDate.toISOString().slice(0, 16);
};

const getProductId = (product) => {
  if (!product) return "";
  return typeof product === "object" ? product._id : product;
};

const getOfferPayload = (form) => {
  const isCombo = form.type === "combo_offer";
  const isQuantityPrice = form.type === "quantity_price";

  return {
    name: form.name.trim(),
    type: form.type,
    product: isCombo ? null : form.product,

    comboItems: isCombo
      ? form.comboItems.map((item) => ({
          product: item.product,
          quantity: Number(item.quantity),
        }))
      : [],

    discountValue:
      isQuantityPrice || isCombo
        ? 0
        : Number(form.discountValue || 0),

    minimumQuantity: isQuantityPrice
      ? Number(form.minimumQuantity)
      : null,

    bundlePrice:
      isQuantityPrice || isCombo
        ? Number(form.bundlePrice)
        : null,

    startDate: form.startDate || null,
    endDate: form.endDate || null,
    isActive: Boolean(form.isActive),
  };
};
const isOfferCurrentlyActive = (offer) => {
  const now = Date.now();

  if (!offer.isActive) return false;

  if (offer.startDate && now < new Date(offer.startDate).getTime()) {
    return false;
  }

  if (offer.endDate && now >= new Date(offer.endDate).getTime()) {
    return false;
  }

  return true;
};
export default function OfferManagement() {
  const [offers, setOffers] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ ...initialForm });
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);



  useEffect(() => {
  const timer = setInterval(() => {
    setOffers((current) => [...current]);
  }, 30000);

  return () => clearInterval(timer);
}, []);


   
  const loadData = async () => {
    setLoading(true);
    setMessage("");

    try {
      const [productData, offerData] = await Promise.all([
  apiFetch("/products"),
  apiFetch("/offers"),
]);

      const productList =
        productData.body?.products ??
        productData.products ??
        productData.data?.products ??
        [];

      const offerList =
        offerData.body?.offers ??
        offerData.offers ??
        offerData.data?.offers ??
        [];

      setProducts(Array.isArray(productList) ? productList : []);
      setOffers(Array.isArray(offerList) ? offerList : []);
    } catch (error) {
      setMessage(error.message || "Could not load products and offers.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // Load once when this page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateField = (event) => {
    const { name, value, type, checked } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const updateComboItem = (index, field, value) => {
    setForm((previous) => ({
      ...previous,
      comboItems: previous.comboItems.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      ),
    }));
  };

  const addComboItem = () => {
    setForm((previous) => ({
      ...previous,
      comboItems: [
        ...previous.comboItems,
        { product: "", quantity: "1" },
      ],
    }));
  };

  const removeComboItem = (index) => {
    setForm((previous) => ({
      ...previous,
      comboItems: previous.comboItems.filter(
        (_, itemIndex) => itemIndex !== index
      ),
    }));
  };

  const resetForm = () => {
    setForm({
      ...initialForm,
      comboItems: initialForm.comboItems.map((item) => ({ ...item })),
    });
    setEditingId(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage("");

    if (!form.name.trim()) {
      setMessage("Please enter an offer name.");
      return;
    }

  const isCombo = form.type === "combo_offer";
const isQuantityPrice = form.type === "quantity_price";

if (!isCombo && !form.product) {
      setMessage("Please select a product for this offer.");
      return;
    }

    if (
      ["product_discount", "percentage_discount"].includes(form.type) &&
      (form.discountValue === "" || Number(form.discountValue) <= 0)
    ) {
      setMessage("Please enter a discount greater than zero.");
      return;
    }

    if (
      form.type === "percentage_discount" &&
      Number(form.discountValue) > 100
    ) {
      setMessage("Percentage discount cannot exceed 100%.");
      return;
    }

    if (
      isQuantityPrice &&
      (!form.minimumQuantity ||
        !Number.isInteger(Number(form.minimumQuantity)) ||
        Number(form.minimumQuantity) < 1)
    ) {
      setMessage("Minimum quantity must be a whole number of at least 1.");
      return;
    }

    if (
      (isQuantityPrice || isCombo) &&
      (form.bundlePrice === "" ||
        !Number.isFinite(Number(form.bundlePrice)) ||
        Number(form.bundlePrice) < 0)
    ) {
      setMessage("Please enter a valid offer price.");
      return;
    }

    if (
      isCombo &&
      (form.comboItems.length < 2 ||
        form.comboItems.some(
          (item) =>
            !item.product ||
            !Number.isInteger(Number(item.quantity)) ||
            Number(item.quantity) < 1 ||
            item.quantity === ""
        ))
    ) {
      setMessage(
        "A combo needs at least two products, each with a valid quantity."
      );
      return;
    }

    if (isCombo) {
      const selectedIds = form.comboItems.map((item) => item.product);

      if (new Set(selectedIds).size !== selectedIds.length) {
        setMessage(
          "Choose each product only once. Increase its quantity instead."
        );
        return;
      }
    }

   

    if (
      form.startDate &&
      form.endDate &&
      new Date(form.endDate) < new Date(form.startDate)
    ) {
      setMessage("End date must be on or after the start date.");
      return;
    }

    setSaving(true);

    try {
      const payload = getOfferPayload(form);
      const isEditing = Boolean(editingId);

      const result = await apiFetch(
  isEditing ? `/offers/${editingId}` : "/offers",
  {
    method: isEditing ? "PATCH" : "POST",
    body: JSON.stringify(payload),
  }
);

      setMessage(
        result.message ||
          (isEditing
            ? "Offer updated successfully."
            : "Offer created successfully.")
      );

      resetForm();
      await loadData();
    } catch (error) {
      setMessage(error.message || "Could not save the offer.");
    } finally {
      setSaving(false);
    }
  };

  const editOffer = (offer) => {
    const comboItems =
      Array.isArray(offer.comboItems) && offer.comboItems.length >= 2
        ? offer.comboItems.map((item) => ({
            product: getProductId(item.product),
            quantity: String(item.quantity ?? 1),
          }))
        : initialForm.comboItems.map((item) => ({ ...item }));

    setForm({
      ...initialForm,
      name: offer.name || "",
      type: offer.type || "product_discount",
      product: getProductId(offer.product),
      comboItems,
      discountValue:
        offer.discountValue === 0 ? "" : String(offer.discountValue ?? ""),
      minimumQuantity: String(offer.minimumQuantity ?? ""),
      bundlePrice: String(offer.bundlePrice ?? ""),
      minimumBill: String(offer.minimumBill ?? 0),
      startDate: formatDateForInput(offer.startDate),
      endDate: formatDateForInput(offer.endDate),
      isActive: offer.isActive ?? true,
     
    });

    setEditingId(offer._id);
    setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

 const toggleOffer = async (offer) => {
  setMessage("");

  try {
  const result = await apiFetch(`/offers/${offer._id}`, {
  method: "PATCH",
  body: JSON.stringify({
    isActive: !offer.isActive,
  }),
});

    setMessage(
      result.message ||
        (offer.isActive ? "Offer deactivated." : "Offer activated.")
    );

    await loadData();
  } catch (error) {
    setMessage(error.message || "Could not change offer status.");
  }
};
  const getOfferTypeLabel = (type) =>
    offerTypes.find((item) => item.value === type)?.label || type;

  const getOfferValue = (offer) => {
    if (offer.type === "percentage_discount") {
      return `${offer.discountValue}% off`;
    }

    if (offer.type === "quantity_price") {
      return `₹${offer.bundlePrice} for ${offer.minimumQuantity} items`;
    }

    if (offer.type === "combo_offer") {
      return `₹${offer.bundlePrice} for combo`;
    }

    if (offer.type === "bill_discount") {
      return `₹${offer.discountValue} off bill`;
    }

    return `₹${offer.discountValue} per item`;
  };

  const getOfferProducts = (offer) => {
    

    if (offer.type === "combo_offer") {
      return (
        offer.comboItems
          ?.map((item) => {
            const name = item.product?.name || "Product";
            return `${name} × ${item.quantity}`;
          })
          .join(" + ") || "Combo products"
      );
    }

    return offer.product?.name || "Product";
  };

  const getDateLabel = (date) =>
    date ? new Date(date).toLocaleDateString() : "No limit";

  return (
    <div style={{ padding: 20, maxWidth: 1200, margin: "0 auto" }}>
      <h2>Offer Management</h2>
      <p>Create product discounts, quantity offers,and combo offers.</p>

      <form
        onSubmit={handleSubmit}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
          padding: 20,
          border: "1px solid #ddd",
          borderRadius: 10,
          marginBottom: 25,
        }}
      >
        <label style={labelStyle}>
          Offer Name
          <input
            name="name"
            value={form.name}
            onChange={updateField}
            placeholder="e.g. Burger Combo Deal"
            required
            style={inputStyle}
          />
        </label>

        <label style={labelStyle}>
          Offer Type
          <select
            name="type"
            value={form.type}
            onChange={(event) => {
              const type = event.target.value;

              setForm((previous) => ({
                ...previous,
                type,
               product: type === "combo_offer" ? "" : previous.product,
                comboItems:
                  previous.comboItems.length >= 2
                    ? previous.comboItems
                    : initialForm.comboItems.map((item) => ({ ...item })),
              }));
            }}
            style={inputStyle}
          >
            {offerTypes.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </label>

      {form.type !== "combo_offer" && (
          <label style={labelStyle}>
            Select Product
            <select
              name="product"
              value={form.product}
              onChange={updateField}
              required
              style={inputStyle}
            >
              <option value="">Choose a product</option>
              {products.map((product) => (
                <option key={product._id} value={product._id}>
                  {product.name} — ₹{product.sellingPrice}
                </option>
              ))}
            </select>
          </label>
        )}

        {form.type === "combo_offer" && (
          <div
            style={{
              gridColumn: "1 / -1",
              border: "1px solid #ddd",
              borderRadius: 8,
              padding: 14,
            }}
          >
            <h3 style={{ marginTop: 0 }}>Products Included in Combo</h3>
            <p>
              Add at least two different products. Set the quantity for each
              product, then enter one total combo price below.
            </p>

            {form.comboItems.map((item, index) => (
              <div
                key={index}
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(180px, 2fr) minmax(100px, 1fr) auto",
                  gap: 10,
                  alignItems: "end",
                  marginBottom: 12,
                }}
              >
                <label style={labelStyle}>
                  Product {index + 1}
                  <select
                    value={item.product}
                    onChange={(event) =>
                      updateComboItem(index, "product", event.target.value)
                    }
                    required
                    style={inputStyle}
                  >
                    <option value="">Choose a product</option>
                    {products.map((product) => (
                      <option key={product._id} value={product._id}>
                        {product.name} — ₹{product.sellingPrice}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={labelStyle}>
                  Quantity
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={item.quantity}
                    onChange={(event) =>
                      updateComboItem(index, "quantity", event.target.value)
                    }
                    required
                    style={inputStyle}
                  />
                </label>

                <button
                  type="button"
                  onClick={() => removeComboItem(index)}
                  disabled={form.comboItems.length <= 2}
                  style={buttonStyle}
                >
                  Remove
                </button>
              </div>
            ))}

            <button type="button" onClick={addComboItem} style={buttonStyle}>
              + Add Another Product
            </button>
          </div>
        )}

        {!["quantity_price", "combo_offer"].includes(form.type) && (
          <label style={labelStyle}>
            {form.type === "percentage_discount"
              ? "Discount Percentage (%)"
              : "Discount Amount (₹)"}
            <input
              name="discountValue"
              type="number"
              min="0.01"
              max={form.type === "percentage_discount" ? "100" : undefined}
              step="0.01"
              value={form.discountValue}
              onChange={updateField}
              required
              style={inputStyle}
            />
          </label>
        )}

        {form.type === "quantity_price" && (
          <label style={labelStyle}>
            Required Quantity
            <input
              name="minimumQuantity"
              type="number"
              min="1"
              step="1"
              value={form.minimumQuantity}
              onChange={updateField}
              required
              style={inputStyle}
            />
          </label>
        )}

        {["quantity_price", "combo_offer"].includes(form.type) && (
          <label style={labelStyle}>
            {form.type === "combo_offer"
              ? "Total Combo Price (₹)"
              : "Total Price for Required Quantity (₹)"}
            <input
              name="bundlePrice"
              type="number"
              min="0"
              step="0.01"
              value={form.bundlePrice}
              onChange={updateField}
              required
              style={inputStyle}
            />
          </label>
        )}

      

        <label style={labelStyle}>
          Start Date and Time (optional)
          <input
            name="startDate"
            type="datetime-local"
            value={form.startDate}
            onChange={updateField}
            style={inputStyle}
          />
        </label>

        <label style={labelStyle}>
          End Date and Time (optional)
          <input
            name="endDate"
            type="datetime-local"
            value={form.endDate}
            onChange={updateField}
            style={inputStyle}
          />
        </label>

        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            name="isActive"
            type="checkbox"
            checked={form.isActive}
            onChange={updateField}
          />
          Offer Active
        </label>

      

        <div style={{ display: "flex", gap: 10, alignItems: "end" }}>
          <button type="submit" disabled={saving} style={buttonStyle}>
            {saving
              ? "Saving..."
              : editingId
                ? "Update Offer"
                : "Add Offer"}
          </button>

          {editingId && (
            <button type="button" onClick={resetForm} style={buttonStyle}>
              Cancel
            </button>
          )}
        </div>
      </form>

      {message && (
        <p role="status" style={{ padding: 10, background: "#f3f3f3" }}>
          {message}
        </p>
      )}

      <h3>Offers List ({offers.length})</h3>

      {loading ? (
        <p>Loading offers...</p>
      ) : offers.length === 0 ? (
        <p>No offers created yet.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {[
                  "Offer",
                  "Product / Combo",
                  "Type",
                  "Discount / Price",
                  "Offer Dates",
                  "Validity",
                  "Actions",
                ].map((heading) => (
                  <th
                    key={heading}
                    style={{
                      padding: 12,
                      textAlign: "left",
                      borderBottom: "1px solid #ddd",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {offers.map((offer) => (
                <tr key={offer._id}>
                  <td style={{ padding: 12, borderBottom: "1px solid #eee" }}>
                    {offer.name}
                  </td>

                  <td style={{ padding: 12, borderBottom: "1px solid #eee" }}>
                    {getOfferProducts(offer)}
                  </td>

                  <td style={{ padding: 12, borderBottom: "1px solid #eee" }}>
                    {getOfferTypeLabel(offer.type)}
                  </td>
<td style={{ padding: 12, borderBottom: "1px solid #eee" }}>
  {getOfferValue(offer)}
</td>
                 

                  <td style={{ padding: 12, borderBottom: "1px solid #eee" }}>
                    {getDateLabel(offer.startDate)}
                    {" – "}
                    {getDateLabel(offer.endDate)}
                  </td>

                <td style={{ padding: 12, borderBottom: "1px solid #eee" }}>
  {offer.endDate &&
  new Date(offer.endDate).getTime() <= Date.now()
    ? "Expired"
    : "Not Expired"}
</td>

                  <td
                    style={{
                      padding: 12,
                      borderBottom: "1px solid #eee",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => editOffer(offer)}
                      style={{ ...buttonStyle, marginRight: 6 }}
                    >
                      Edit
                    </button>

             <button
  type="button"
  onClick={() => toggleOffer(offer)}
  style={buttonStyle}
>
  {offer.isActive ? "Deactivate" : "Activate"}
</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
