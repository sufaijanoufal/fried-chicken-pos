import { useEffect, useMemo, useState } from "react";
import "../css/Billing.css";
import { apiFetch } from "../utils/api";
import { SERVER_URL } from "../utils/config";

const roundMoney = (amount) =>
  Math.round((amount + Number.EPSILON) * 100) / 100;

const getProductId = (product) =>
  typeof product === "object" ? product?._id : product;

const isOfferCartItem = (item) => item.cartType === "offer";

const getCartLineId = (item) => item.cartLineId || item._id;

const isQuantityOffer = (offer) =>
  offer.type === "quantity_price" || offer.type === "quantity_discount";

const getOfferRequirements = (offer) => {
  const requirements = new Map();

  if (offer.type === "combo_offer") {
    for (const item of offer.comboItems || []) {
      const productId = getProductId(item.product);
      const quantity = Number(item.quantity || 1);

      if (!productId || !Number.isInteger(quantity) || quantity < 1) {
        return null;
      }

      requirements.set(
        productId,
        (requirements.get(productId) || 0) + quantity
      );
    }

    return requirements.size ? requirements : null;
  }



  const productId = getProductId(offer.product);
  const quantity = isQuantityOffer(offer)
    ? Number(offer.minimumQuantity || 1)
    : 1;

  if (!productId || !Number.isInteger(quantity) || quantity < 1) {
    return null;
  }

  requirements.set(productId, quantity);
  return requirements;
};

export default function Billing() {
  const [products, setProducts] = useState([]);
  const [offers, setOffers] = useState([]);
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offerError, setOfferError] = useState("");
  const [appliedOfferApplications, setAppliedOfferApplications] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedSale, setCompletedSale] = useState(null);
  
useEffect(() => {
  const loadData = async () => {
    setLoading(true);
    setError("");

    try {
      const [productsData, offersData] = await Promise.all([
        apiFetch("/products"),
        apiFetch("/offers"),
      ]);

      const loadedProducts = Array.isArray(productsData)
        ? productsData
        : productsData.data?.products ||
          productsData.products ||
          productsData.data ||
          [];

      const loadedOffers = Array.isArray(offersData)
        ? offersData
        : offersData.data?.offers ||
          offersData.offers ||
          offersData.data ||
          [];

      setProducts(
        loadedProducts.filter(
          (product) => product.isAvailable !== false
        )
      );

      setOffers(loadedOffers);
    } catch (err) {
      setError(err.message || "Unable to load billing data.");
    } finally {
      setLoading(false);
    }
  };

  loadData();
}, []);

  /* ---------- price helpers ---------- */

  const findProduct = (productId) =>
    products.find((entry) => entry._id === productId);

  const getProductPrice = (offer) =>
    Number(findProduct(getProductId(offer.product))?.sellingPrice || 0);

  // Regular (non-offer) price of one combo set.
  const getNormalComboTotal = (offer) =>
    roundMoney(
      (offer.comboItems || []).reduce(
        (sum, comboItem) =>
          sum +
          Number(
            findProduct(getProductId(comboItem.product))?.sellingPrice || 0
          ) *
            Number(comboItem.quantity || 1),
        0
      )
    );

  // Regular price of an offer line in the cart (before discount).
  const getOfferCartTotal = (item) => {
    const offer = item.offer;
    const quantity = Number(item.quantity || 1);

    if (offer.type === "combo_offer") {
      return getNormalComboTotal(offer) * quantity;
    }

    const unitCount = isQuantityOffer(offer)
      ? Number(offer.minimumQuantity || 1)
      : 1;

    return getProductPrice(offer) * unitCount * quantity;
  };

  const getCartSubtotal = (cartItems) =>
    roundMoney(
      cartItems.reduce((sum, item) => {
        if (isOfferCartItem(item)) {
          return sum + getOfferCartTotal(item);
        }

        return (
          sum + Number(item.sellingPrice || 0) * Number(item.quantity || 0)
        );
      }, 0)
    );

  // Price shown for one unit of an offer.
  const getOfferUnitPrice = (offer) => {
    if (offer.type === "combo_offer" || isQuantityOffer(offer)) {
      return Number(offer.bundlePrice || 0);
    }

    const price = getProductPrice(offer);

    if (offer.type === "product_discount") {
      return Math.max(0, price - Number(offer.discountValue || 0));
    }

    if (offer.type === "percentage_discount") {
      return roundMoney(price * (1 - Number(offer.discountValue || 0) / 100));
    }

    return 0;
  };

  const subtotal = useMemo(
    () => getCartSubtotal(cart),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cart, products]
  );

  /* ---------- offers ---------- */

  const isOfferActive = (offer) => {
    if (offer.isActive === false || offer.active === false) return false;

    const now = new Date();
    if (offer.startDate && new Date(offer.startDate) > now) return false;
    if (offer.endDate && new Date(offer.endDate) < now) return false;

    return true;
  };

  // Quantities reserved by offers already applied to this bill.
  const reservedQuantities = useMemo(() => {
    const reserved = new Map();

    for (const application of appliedOfferApplications) {
      const offer = application.offer;
     if (!offer) continue;

      const requirements = getOfferRequirements(offer);
      if (!requirements) continue;

      for (const [productId, perApplication] of requirements) {
        reserved.set(
          productId,
          (reserved.get(productId) || 0) +
            perApplication * Number(application.quantity || 1)
        );
      }
    }

    return reserved;
  }, [appliedOfferApplications]);

  const getEligibility = (
    offer,
    cartItems = cart,
    reserved = reservedQuantities
  ) => {
    if (!isOfferActive(offer)) {
      return { eligible: false, reason: "Offer is not currently active." };
    }


    const requirements = getOfferRequirements(offer);
    if (!requirements) {
      return { eligible: false, reason: "Offer is not configured correctly." };
    }

    for (const [productId, requiredQuantity] of requirements) {
      const cartItem = cartItems.find((item) => item._id === productId);
      const availableQuantity =
        Number(cartItem?.quantity || 0) - Number(reserved.get(productId) || 0);

      if (availableQuantity < requiredQuantity) {
        return {
          eligible: false,
          reason: "Add the required products or quantities.",
        };
      }
    }

    return { eligible: true, reason: "" };
  };

  const activeOffers = useMemo(
    () => offers.filter(isOfferActive),
    [offers]
  );

  const getOfferProductLabel = (offer) => {
   

    if (offer.type === "combo_offer") {
      const names = (offer.comboItems || []).map((item) => {
        const productId = getProductId(item.product);
        const product =
          findProduct(productId) ||
          (typeof item.product === "object" ? item.product : null);
        return `${Number(item.quantity || 1)} × ${product?.name || "Product"}`;
      });
      return names.length ? `Products: ${names.join(", ")}` : "Combo products";
    }

    const productId = getProductId(offer.product);
    const product =
      findProduct(productId) ||
      (typeof offer.product === "object" ? offer.product : null);

    return `Product: ${product?.name || "Product"}`;
  };

  const getOfferCartProducts = (offer) => {
    if (offer.type === "combo_offer") {
      return (offer.comboItems || []).map((comboItem, index) => {
        const productId = getProductId(comboItem.product);

        const product =
          findProduct(productId) ||
          (typeof comboItem.product === "object" ? comboItem.product : null);

        return {
          productId,
          name: product?.name || "Product",
          quantity: Number(comboItem.quantity || 1),
          id: `${productId || "product"}-${index}`,
        };
      });
    }

   

    const productId = getProductId(offer.product);

    const product =
      findProduct(productId) ||
      (typeof offer.product === "object" ? offer.product : null);

    return [
      {
        productId,
        name: product?.name || "Product",
        quantity: isQuantityOffer(offer)
          ? Number(offer.minimumQuantity || 1)
          : 1,
        id: productId || "product",
      },
    ];
  };

  const getOfferDescription = (offer) => {
    switch (offer.type) {
      case "combo_offer": {
        const names = (offer.comboItems || []).map((item) => {
          const productId = getProductId(item.product);
          const product = findProduct(productId);
          const name =
            product?.name ||
            (typeof item.product === "object" ? item.product?.name : "") ||
            "Product";
          return `${item.quantity || 1} × ${name}`;
        });
        return names.length
          ? `Combo: ${names.join(", ")}`
          : "Special combo offer";
      }
      case "product_discount":
        return `₹${Number(offer.discountValue || 0).toFixed(2)} off per item`;
      case "percentage_discount":
        return `${Number(offer.discountValue || 0)}% discount per item`;
      case "quantity_price":
      case "quantity_discount":
        return `${Number(offer.minimumQuantity || 1)} items for a special price`;
      default:
        return offer.description || "Special offer";
    }
  };

  const getOfferPrice = (offer) => {
    if (offer.type === "combo_offer" || isQuantityOffer(offer)) {
      return `₹${Number(offer.bundlePrice || 0).toFixed(2)}`;
    }
    if (offer.type === "percentage_discount") {
      return `${Number(offer.discountValue || 0)}% OFF`;
    }
    return `₹${Number(offer.discountValue || 0).toFixed(2)} OFF`;
  };

  /* ---------- cart actions ---------- */

  const addToCart = (product) => {
    setError("");
    setOfferError("");
    if (!product || product.isAvailable === false) return;

    setCart((currentCart) => {
      const existing = currentCart.find((item) => item._id === product._id);
      if (existing) {
        return currentCart.map((item) =>
          item._id === product._id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      return [...currentCart, { ...product, quantity: 1 }];
    });
  };

  const changeQuantity = (productId, amount) => {
    setError("");
    setOfferError("");

    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item._id === productId
            ? { ...item, quantity: item.quantity + amount }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeOfferLine = (item) => {
    setCart((current) =>
      current.filter((entry) => getCartLineId(entry) !== getCartLineId(item))
    );

    setAppliedOfferApplications((current) =>
      current.filter(
        (application) => application.applicationId !== item.applicationId
      )
    );

    setOfferError("");
  };

  const changeOfferQuantity = (item, amount) => {
    setError("");
    setOfferError("");

    if (item.quantity + amount < 1) {
      removeOfferLine(item);
      return;
    }

    setCart((current) =>
      current.map((entry) =>
        getCartLineId(entry) === getCartLineId(item)
          ? { ...entry, quantity: entry.quantity + amount }
          : entry
      )
    );

    setAppliedOfferApplications((current) =>
      current.map((application) =>
        application.applicationId === item.applicationId
          ? {
              ...application,
              quantity: Math.max(1, Number(application.quantity || 1) + amount),
            }
          : application
      )
    );
  };

  const addOfferProductsToCart = (offer) => {
    setError("");
    setOfferError("");

  

    const requirements = getOfferRequirements(offer);

    if (!requirements) {
      setOfferError("This offer is not configured correctly.");
      return;
    }

    for (const productId of requirements.keys()) {
      const product = findProduct(productId);

      if (!product || product.isAvailable === false) {
        setOfferError(
          "One or more products required for this offer are unavailable."
        );
        return;
      }
    }

    const applicationId = `${offer._id}-${Date.now()}-${Math.random()}`;

    const offerCartItem = {
      _id: `offer-${applicationId}`,
      cartLineId: `offer-${applicationId}`,
      applicationId,
      cartType: "offer",
      offerId: offer._id,
      offer,
      name: offer.name,
      description: getOfferDescription(offer),
      products: getOfferCartProducts(offer),
      quantity: 1,
      sellingPrice: getOfferUnitPrice(offer),
    };

    setCart((currentCart) => [...currentCart, offerCartItem]);

    setAppliedOfferApplications((current) => [
      ...current,
      {
        applicationId,
        offerId: offer._id,
        offer,
        quantity: 1,
        source: "auto",
      },
    ]);
  };

  const applyOffer = (offer) => {
    setError("");
    setOfferError("");

    const eligibility = getEligibility(offer);
    if (!eligibility.eligible) {
      setOfferError(eligibility.reason || "This offer is not eligible.");
      return;
    }

    if (
      appliedOfferApplications.some(
        (application) => application.offerId === offer._id
      )
    ) {
      setOfferError("This offer is already applied to the bill.");
      return;
    }

    setAppliedOfferApplications((current) => [
      ...current,
      {
        applicationId: `${offer._id}-${Date.now()}-${Math.random()}`,
        offerId: offer._id,
        offer,
        quantity: 1,
        source: "manual",
      },
    ]);
  };

  const removeAppliedOffer = (applicationId) => {
    // If the application came from an offer line in the cart, remove that line too.
    setCart((current) =>
      current.filter((entry) => entry.applicationId !== applicationId)
    );
    setAppliedOfferApplications((current) =>
      current.filter(
        (application) => application.applicationId !== applicationId
      )
    );
    setOfferError("");
  };

  const getApplicationDiscount = (application) => {
    const offer = application.offer;
    const count = Number(application.quantity || 1);

   

    if (offer.type === "combo_offer") {
      return roundMoney(
        Math.max(
          0,
          (getNormalComboTotal(offer) - Number(offer.bundlePrice || 0)) * count
        )
      );
    }

    const unitPrice = getProductPrice(offer);

    if (offer.type === "product_discount") {
      return Math.max(0, Number(offer.discountValue || 0) * count);
    }

    if (offer.type === "percentage_discount") {
      return Math.max(
        0,
        (unitPrice * Number(offer.discountValue || 0) * count) / 100
      );
    }

    if (isQuantityOffer(offer)) {
      const quantity = Number(offer.minimumQuantity || 1);

      return roundMoney(
        Math.max(
          0,
          (unitPrice * quantity - Number(offer.bundlePrice || 0)) * count
        )
      );
    }

    return 0;
  };

 const discountAmount = useMemo(() => {
  const rawDiscount = appliedOfferApplications.reduce(
    (sum, application) => sum + getApplicationDiscount(application),
    0
  );

  return roundMoney(
    Math.min(Math.max(rawDiscount, 0), subtotal)
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [appliedOfferApplications, cart, products, subtotal]);

const total = roundMoney(Math.max(0, subtotal - discountAmount));

  /* ---------- sale ---------- */

  // Converts the cart (normal items + offer lines) into plain product quantities.
  const buildSaleItems = () => {
    const itemMap = new Map();

    for (const item of cart) {
      if (isOfferCartItem(item)) {
        const offer = item.offer;
        let requirements = [];

        if (offer.type === "combo_offer") {
          requirements = (offer.comboItems || []).map((comboItem) => ({
            productId: getProductId(comboItem.product),
            quantity: Number(comboItem.quantity || 1) * item.quantity,
          }));
        } else if (
          isQuantityOffer(offer) ||
          offer.type === "product_discount" ||
          offer.type === "percentage_discount"
        ) {
          requirements = [
            {
              productId: getProductId(offer.product),
              quantity:
                (isQuantityOffer(offer)
                  ? Number(offer.minimumQuantity || 1)
                  : 1) * item.quantity,
            },
          ];
        } else {
          throw new Error(`Unsupported offer type: "${offer.type}".`);
        }

        for (const requirement of requirements) {
          const productId = requirement.productId;

          if (
            !productId ||
            !Number.isInteger(requirement.quantity) ||
            requirement.quantity < 1
          ) {
            throw new Error(`Invalid product quantity in "${offer.name}".`);
          }

          itemMap.set(
            productId,
            (itemMap.get(productId) || 0) + requirement.quantity
          );
        }
      } else {
        itemMap.set(
          item._id,
          (itemMap.get(item._id) || 0) + Number(item.quantity)
        );
      }
    }

    return Array.from(itemMap, ([productId, quantity]) => ({
      productId,
      quantity,
    }));
  };

  const completeSale = async () => {
    setError("");
    setOfferError("");

    if (cart.length === 0) {
      setError("Please add at least one product.");
      return;
    }

    setIsSubmitting(true);

    try {
      const data = await apiFetch("/sales", {
  method: "POST",
  body: JSON.stringify({
    items: buildSaleItems(),
    paymentMethod,
    offerApplications: appliedOfferApplications.map((application) => ({
      offerId: application.offerId,
      quantity: Number(application.quantity || 1),
    })),
  }),
});

     

const savedSale = data.data?.sale || data.sale || {};

if (savedSale.billNumber == null) {
  throw new Error(
    "Sale was saved, but the server did not return a bill number. Check Sales History before retrying."
  );
}

setCompletedSale({
  ...savedSale,
  items: savedSale.items || [],
  paymentMethod: savedSale.paymentMethod || paymentMethod,
});

setCart([]);
setAppliedOfferApplications([]);
setPaymentMethod("cash");
setOfferError("");
    } catch (err) {
      setError(
        err.message ||
          `Unable to connect to the POS server at ${SERVER_URL}.`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

if (completedSale) {
  const billNo =
    completedSale.billNumber != null
      ? String(completedSale.billNumber).padStart(6, "0")
      : "N/A";

  const receiptDate = new Date(
    completedSale.createdAt || Date.now()
  ).toLocaleString("en-IN");

  const receiptItems = completedSale.items || [];

  const subtotal = Number(completedSale.subtotal || 0);
  const discount = Number(completedSale.discountAmount || 0);
  const total = Number(completedSale.totalAmount || 0);

  return (
    <div className="billing-page receipt-page">
      <section className="billing-cart receipt-card">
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
              <strong>{billNo}</strong>
            </p>

            <p>
              <span>Date</span>
              <span>{receiptDate}</span>
            </p>

            <p>
              <span>Payment</span>
              <strong>
                {String(
                  completedSale.paymentMethod || "cash"
                ).toUpperCase()}
              </strong>
            </p>
          </div>

          <div className="receipt-divider" />

          <div className="receipt-items">
            <div className="receipt-item receipt-item-heading">
              <span>Item</span>
              <span>Qty</span>
              <span>Amount</span>
            </div>

            {receiptItems.map((item, index) => {
              const itemName =
                item.name ||
                item.productName ||
                item.product?.name ||
                item.product?.productName ||
                "Product";

              const quantity = Number(item.quantity || 0);

              const unitPrice = Number(
                item.sellingPrice ??
                  item.price ??
                  item.unitPrice ??
                  item.product?.sellingPrice ??
                  0
              );

              const lineTotal = Number(
                item.lineTotal ??
                  item.total ??
                  item.subtotal ??
                  unitPrice * quantity
              );

              return (
                <div
                  className="receipt-item"
                  key={item._id || item.product?._id || index}
                >
                  <span className="receipt-item-name">
                    {itemName}
                    <small>₹{unitPrice.toFixed(2)} each</small>
                  </span>

                  <span>{quantity}</span>

                  <strong>₹{lineTotal.toFixed(2)}</strong>
                </div>
              );
            })}
          </div>

          <div className="receipt-divider" />

          <div className="receipt-totals">
            <p>
              <span>Subtotal</span>
              <span>₹{subtotal.toFixed(2)}</span>
            </p>

            <p>
              <span>Discount</span>
              <span>−₹{discount.toFixed(2)}</span>
            </p>

            <p className="receipt-grand-total">
              <strong>TOTAL</strong>
              <strong>₹{total.toFixed(2)}</strong>
            </p>
          </div>

          <div className="receipt-divider" />

          <footer className="receipt-footer">
            <p>Thank you!</p>
            <p>Please visit again.</p>
          </footer>
        </div>

        <div className="receipt-actions">
          <button
            type="button"
            className="billing-complete-button"
            onClick={() => window.print()}
          >
            Print Bill
          </button>

          <button
            type="button"
            className="billing-complete-button"
            onClick={() => setCompletedSale(null)}
          >
            New Bill
          </button>
        </div>
      </section>
    </div>
  );
}

  if (loading) {
    return <div className="billing-loading">Loading billing screen...</div>;
  }

  return (
    <div className="billing-page">
      <section className="billing-products">
        {offerError && <div className="billing-error">{offerError}</div>}

        {activeOffers.length > 0 && (
          <section className="billing-offers">
            <h2>Available Offers</h2>
            <div className="billing-offers-list">
              {activeOffers.map((offer) => {
                const isApplied = appliedOfferApplications.some(
                  (application) => application.offerId === offer._id
                );
                const eligibility = getEligibility(offer);

                return (
                  <article className="billing-offer-card" key={offer._id}>
                    <h3>{offer.name}</h3>
                    <p className="billing-offer-product">
                      {getOfferProductLabel(offer)}
                    </p>
                    <p>{getOfferDescription(offer)}</p>
                    <strong>{getOfferPrice(offer)}</strong>

                  <button
  type="button"
  className="offer-apply-link"
  onClick={() => addOfferProductsToCart(offer)}
  disabled={isSubmitting}
>
  Add items
</button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <h2>Products</h2>
        {error && <div className="billing-error">{error}</div>}

        <div className="billing-product-scroll">
          <div className="billing-product-grid">
            {products.map((product) => (
              <button
                type="button"
                className="billing-product-card"
                key={product._id}
                onClick={() => addToCart(product)}
                disabled={isSubmitting}
              >
                <div className="billing-product-image">
                  {product.image ? (
                    <img
                      src={
                        product.image.startsWith("http")
                          ? product.image
                          : `${SERVER_URL}${product.image}`
                      }
                      alt={product.name}
                    />
                  ) : (
                    <span>{product.name?.charAt(0) || "P"}</span>
                  )}
                </div>
                <strong>{product.name}</strong>
                <span>₹{Number(product.sellingPrice || 0).toFixed(2)}</span>
              </button>
            ))}
            {products.length === 0 && <p>No available products found.</p>}
          </div>
        </div>
      </section>

      <aside className="billing-cart">
        <h2>Current Bill</h2>

        {cart.length === 0 ? (
          <p className="billing-empty">Tap a product to add it to the bill.</p>
        ) : (
          <div className="billing-cart-items">
            {cart.map((item) => (
              <div className="billing-cart-item" key={getCartLineId(item)}>
                <div className="billing-cart-item-info">
                  <strong>{item.name}</strong>

                  {isOfferCartItem(item) ? (
                    <>
                      <span>{item.description}</span>

                      <span>
                        Offer price: ₹{getOfferUnitPrice(item.offer).toFixed(2)}
                      </span>

                      <div className="cart-offer-products">
                        <strong>Includes:</strong>
                        {item.products?.length > 0 ? (
                          item.products.map((product) => (
                            <div key={product.id}>
                              • {product.name} × {product.quantity}
                            </div>
                          ))
                        ) : (
                          <div>No products listed for this offer.</div>
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <span>
                        ₹{Number(item.sellingPrice || 0).toFixed(2)} each
                      </span>
                      <span>
                        Total: ₹
                        {(Number(item.sellingPrice || 0) * item.quantity).toFixed(
                          2
                        )}
                      </span>
                    </>
                  )}
                </div>

                <div className="billing-quantity-controls">
                  <button
                    type="button"
                    onClick={() =>
                      isOfferCartItem(item)
                        ? changeOfferQuantity(item, -1)
                        : changeQuantity(item._id, -1)
                    }
                    disabled={isSubmitting}
                    aria-label={`Decrease ${item.name}`}
                  >
                    −
                  </button>

                  <span>{item.quantity}</span>

                  <button
                    type="button"
                    onClick={() =>
                      isOfferCartItem(item)
                        ? changeOfferQuantity(item, 1)
                        : changeQuantity(item._id, 1)
                    }
                    disabled={isSubmitting}
                    aria-label={`Increase ${item.name}`}
                  >
                    +
                  </button>
                </div>

                {isOfferCartItem(item) && (
                  <button
                    type="button"
                    className="cart-offer-apply"
                    onClick={() => removeOfferLine(item)}
                    disabled={isSubmitting}
                  >
                    Remove offer
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {appliedOfferApplications.length > 0 && (
          <section className="cart-available-offers">
            <h3>Applied Offers</h3>

            <div className="billing-applied-offers-list">
              {appliedOfferApplications.map((application) => (
                <div
                  className="billing-applied-offer"
                  key={application.applicationId}
                >
                  <div className="cart-offer-details">
                    <strong>{application.offer.name}</strong>
                    <span>{getOfferDescription(application.offer)}</span>
                    <b>
                      Discount: ₹
                      {getApplicationDiscount(application).toFixed(2)}
                    </b>
                  </div>

                  <button
                    type="button"
                    className="cart-offer-apply"
                    onClick={() =>
                      removeAppliedOffer(application.applicationId)
                    }
                    disabled={isSubmitting}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="billing-summary">
          <div className="billing-summary-row">
            <span>Subtotal</span>
            <strong>₹{subtotal.toFixed(2)}</strong>
          </div>

          <div className="billing-summary-row">
            <span>Discount</span>
            <strong>− ₹{discountAmount.toFixed(2)}</strong>
          </div>

          <div className="billing-summary-row billing-total">
            <span>Total</span>
            <strong>₹{total.toFixed(2)}</strong>
          </div>

          {error && <div className="billing-error">{error}</div>}

          <h3>Payment Method</h3>

          <div className="billing-payment-methods">
            <button
              type="button"
              className={paymentMethod === "cash" ? "payment-active" : ""}
              onClick={() => setPaymentMethod("cash")}
              disabled={isSubmitting}
            >
              Cash
            </button>

            <button
              type="button"
              className={paymentMethod === "card" ? "payment-active" : ""}
              onClick={() => setPaymentMethod("card")}
              disabled={isSubmitting}
            >
              Card
            </button>

            <button
              type="button"
              className={paymentMethod === "upi" ? "payment-active" : ""}
              onClick={() => setPaymentMethod("upi")}
              disabled={isSubmitting}
            >
              UPI
            </button>
          </div>

          <button
            type="button"
            className="billing-complete-button"
            onClick={completeSale}
            disabled={isSubmitting || cart.length === 0}
          >
            {isSubmitting ? "Processing..." : "Complete Sale"}
          </button>
        </section>
      </aside>
    </div>
  );
}
