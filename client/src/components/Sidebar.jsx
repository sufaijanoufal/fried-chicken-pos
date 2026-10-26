
export default function Sidebar({
  session,
  activePage,
  setActivePage,
  onLogout,
}) {
  const navigationItems = [
    { id: "dashboard", label: "Dashboard", icon: "▦", roles: ["admin"] },
    { id: "billing", label: "Billing", icon: "🛒", roles: ["admin", "staff"] },
    { id: "products", label: "Products", icon: "▣", roles: ["admin"] },
    { id: "staff", label: "Staff Management", icon: "♙", roles: ["admin"] },
    { id: "sales", label: "Sales History", icon: "▤", roles: ["admin"] },
    { id: "offers", label: "Offer Management", icon: "🏷️", roles: ["admin"] },
  ];

  const visibleItems = navigationItems.filter((item) =>
    item.roles.includes(session.role)
  );

  return (
    <aside className="pos-sidebar">
      <div className="brand">
        <div className="brand-mark">MFC</div>

        <div className="brand-text">
          <h1>MFC</h1>
          <span>FRIED CHICKEN</span>
        </div>
      </div>

      <div className="sidebar-section-label">MAIN MENU</div>

      <nav className="sidebar-nav" aria-label="Main navigation">
        {visibleItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item ${
              activePage === item.id ? "active" : ""
            }`}
            onClick={() => setActivePage(item.id)}
            aria-current={activePage === item.id ? "page" : undefined}
          >
            <span className="nav-icon" aria-hidden="true">
              {item.icon}
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="user-avatar">
          {(session.name || "U").charAt(0).toUpperCase()}
        </div>

        <div className="sidebar-user">
          <strong>{session.name}</strong>
          <span>
            {session.role === "admin" ? "Administrator" : "Billing Staff"}
          </span>
        </div>

        <button
          type="button"
          className="sidebar-logout"
          onClick={onLogout}
          aria-label="Logout"
          title="Logout"
        >
          ↪
        </button>
      </div>
    </aside>
  );
}
