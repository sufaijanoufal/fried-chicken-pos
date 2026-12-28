
import { useEffect, useState } from "react";
import "../css/product.css";
import { apiFetch } from "../utils/api";
import { SERVER_URL } from "../utils/config";

const emptyForm = {
  _id: null,
  name: "",
  description:"",
  sellingPrice: "",
};

const getProductList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.products)) return data.products;
  if (Array.isArray(data.data?.products)) return data.data.products;
  if (Array.isArray(data.data)) return data.data;
  return [];
};

const getImageUrl = (image) => {
  if (!image) return "";

  // Cloudinary or another absolute URL
  if (image.startsWith("http://") || image.startsWith("https://")) {
    return image;
  }

  // Older locally stored product images
  return `${SERVER_URL}${image}`;
};

const ProductManagement = () => {
  const [products, setProducts] = useState([]);
  const [formData, setFormData] = useState(emptyForm);
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
const [imagePreview, setImagePreview] = useState("");
const [updatingId, setUpdatingId] = useState(null);

useEffect(() => {
  if (!imagePreview?.startsWith("blob:")) return;

  return () => URL.revokeObjectURL(imagePreview);
}, [imagePreview]);

  const isEditing = Boolean(formData._id);

 const loadProducts = async () => {
  setLoading(true);
  setError("");

  try {
    const data = await apiFetch("/products");
    setProducts(getProductList(data));
  } catch (err) {
    setError(err.message);
  } finally {
    setLoading(false);
  }
};

useEffect(() => {
  const timer = setTimeout(() => {
    loadProducts();
  }, 0);

  return () => clearTimeout(timer);
}, []);

  const filteredProducts = products.filter((product) =>
    product.name.toLowerCase().includes(searchTerm.trim().toLowerCase())
  );

  
const openAddModal = () => {
  setFormData(emptyForm);
  setSelectedImage(null);
  setImagePreview("");
  setError("");
  setMessage("");
  setIsModalOpen(true);
};

const openEditModal = (product) => {
  setFormData({
    _id: product._id,
    name: product.name,
    description: product.description || "",
    sellingPrice: String(product.sellingPrice),
  });

  setSelectedImage(null);
  setImagePreview(getImageUrl(product.image));

  setError("");
  setMessage("");
  setIsModalOpen(true);
};

const closeModal = () => {
  if (saving) return;

  setIsModalOpen(false);
  setFormData(emptyForm);
  setSelectedImage(null);
  setImagePreview("");
  setError("");
};


  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((current) => ({
      ...current,
      [name]: value,
    }));
  };

 
const handleSubmit = async (e) => {
  e.preventDefault();

  setError("");
  setMessage("");

  const name = formData.name.trim();
  const sellingPrice = Number(formData.sellingPrice);

  if (!name) {
    setError("Please enter a product name.");
    return;
  }

  if (
    formData.sellingPrice === "" ||
    !Number.isFinite(sellingPrice) ||
    sellingPrice < 0
  ) {
    setError("Please enter a valid selling price.");
    return;
  }

  setSaving(true);

  try {
    const payload = new FormData();

    payload.append("name", name);
    payload.append("description", formData.description.trim());
    payload.append("sellingPrice", String(sellingPrice));

    if (selectedImage) {
      payload.append("image", selectedImage);
    }

    if (isEditing) {
     await apiFetch(`/products/${formData._id}`, {
  method: "PATCH",
  body: payload,
});

      setMessage("Product updated successfully.");
    } else {
     await apiFetch("/products", {
  method: "POST",
  body: payload,
});

      setMessage("Product added successfully.");
    }

    setIsModalOpen(false);
    setFormData(emptyForm);
    setSelectedImage(null);
    setImagePreview("");

    await loadProducts();
  } catch (err) {
    setError(err.message);
  } finally {
    setSaving(false);
  }
};

const handleImageChange = (e) => {
  const file = e.target.files?.[0];

  setSelectedImage(null);
  setImagePreview("");
  setError("");

  if (!file) return;

  const allowedTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
  ];

  if (!allowedTypes.includes(file.type)) {
    setError("Choose a JPG, PNG, or WebP image.");
    e.target.value = "";
    return;
  }

  if (file.size > 2 * 1024 * 1024) {
    setError("Image size must be 2 MB or less.");
    e.target.value = "";
    return;
  }

  setSelectedImage(file);
  setImagePreview(URL.createObjectURL(file));
};

  const handleAvailabilityToggle = async (product) => {
     setUpdatingId(product._id);

    try {
      await apiFetch(`/products/${product._id}/availability`, {
  method: "PATCH",
  body: JSON.stringify({
    isAvailable: !product.isAvailable,
  }),
});

      setMessage(
        product.isAvailable
          ? `${product.name} marked unavailable.`
          : `${product.name} marked available.`
      );

      await loadProducts();
    } catch (err) {
      setError(err.message);
    } finally {
    setUpdatingId(null);
  }
  };

  return (
    <div className="product-management">
      <div className="product-page-header">
        <div>
          <h2>Products</h2>
          <p>Manage your fried chicken menu and selling prices.</p>
        </div>

        <button type="button" onClick={openAddModal}>
          + Add Product
        </button>
      </div>

      <div className="product-search">
        <input
          type="search"
          placeholder="Search products by name..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          aria-label="Search products"
        />
        <span>{filteredProducts.length} products</span>
      </div>

      {error && !isModalOpen && (
        <p className="error-message" role="alert">{error}</p>
      )}

      {message && (
        <p className="success-message" role="status">{message}</p>
      )}

      {loading ? (
        <p>Loading products...</p>
      ) : filteredProducts.length === 0 ? (
        <div className="product-empty-state">
          <h3>{searchTerm ? "No matching products" : "No products yet"}</h3>
          <p>
            {searchTerm
              ? "Try a different search term."
              : "Add your first product to get started."}
          </p>
          {!searchTerm && (
            <button type="button" onClick={openAddModal}>
              + Add Product
            </button>
          )}
        </div>
      ) : (
        <div className="product-table-wrapper">
          <table className="product-table">
            <thead>
              <tr>
                <th>Product Name</th>
                <th>Description</th>
                <th>Selling Price</th>
                 <th>Image</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product._id}>
                  <td>{product.name}</td>
                   <td className="product-description-cell">
  {product.description || "—"}
</td>
                  <td>{Number(product.sellingPrice).toFixed(2)}</td>
                 
<td>
  {product.image ? (
   <img
  src={getImageUrl(product.image)}
  alt={product.name}
  className="product-thumbnail"
/>
  ) : (
    <div className="product-thumbnail-placeholder">
      No image
    </div>
  )}
</td>

                  <td>
                    <span
                      className={`product-status ${
                        product.isAvailable ? "available" : "unavailable"
                      }`}
                    >
                      {product.isAvailable ? "Available" : "Unavailable"}
                    </span>

                  </td>
                  <td>
                    <div className="product-row-actions">
                      <button
                        type="button"
                        onClick={() => openEditModal(product)}
                      >
                        Edit
                      </button>
                     <button
  type="button"
  onClick={() => handleAvailabilityToggle(product)}
  disabled={updatingId === product._id}
>
  {updatingId === product._id
    ? "Updating..."
    : product.isAvailable
      ? "Disable"
      : "Enable"}
</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isModalOpen && (
        <div
          className="product-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div
            className="product-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
          >
            <div className="product-modal-header">
              <div>
                <h3 id="product-modal-title">
                  {isEditing ? "Edit Product" : "Add Product"}
                </h3>
                <p>
                  {isEditing
                    ? "Update the product details."
                    : "Enter the new product details."}
                </p>
              </div>

              <button
                type="button"
                className="product-modal-close"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="product-modal-body">
                {error && (
                  <p className="error-message" role="alert">{error}</p>
                )}

                <div className="form-group">
                  <label htmlFor="modal-product-name">Product Name</label>
                  <input
                    id="modal-product-name"
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="e.g. Crispy Chicken Burger"
                    maxLength={100}
                    required
                    autoFocus
                  />
                </div>
                <div className="form-group">
  <label htmlFor="modal-product-description">
    Product Description / Combo Contents
  </label>

  <textarea
    id="modal-product-description"
    name="description"
    value={formData.description}
    onChange={handleChange}
    placeholder="e.g. 2 pieces of chicken, regular fries, and 1 soft drink"
    maxLength={500}
    rows={3}
  />

  <small>
    Optional. Describe the items included in this product or combo.
    Maximum 500 characters.
  </small>
</div>

                <div className="form-group">
                  <label htmlFor="modal-product-price">Selling Price</label>
                  <input
                    id="modal-product-price"
                    type="number"
                    name="sellingPrice"
                    value={formData.sellingPrice}
                    onChange={handleChange}
                    placeholder="Enter selling price"
                    min="0"
                    step="0.01"
                    required
                  />
                </div>
                
<div className="form-group">
  <label htmlFor="modal-product-image">
    Product Image
  </label>

  <input
    id="modal-product-image"
    type="file"
    accept="image/jpeg,image/png,image/webp"
    onChange={handleImageChange}
  />

  <small>JPG, PNG, or WebP. Maximum size: 2 MB.</small>

  {imagePreview && (
    <div className="product-image-preview">
      <img
        src={imagePreview}
        alt="Product preview"
      />
    </div>
  )}

  {isEditing && (
    <small>
      Select a new image to replace the current one.
      Leave empty to keep the existing image.
    </small>
  )}
</div>

              </div>

              <div className="product-modal-footer">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button type="submit" disabled={saving}>
                  {saving
                    ? "Saving..."
                    : isEditing
                      ? "Save Changes"
                      : "Add Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductManagement;
