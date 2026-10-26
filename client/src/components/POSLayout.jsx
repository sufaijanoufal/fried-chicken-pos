
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

export default function POSLayout({
  session,
  activePage,
  setActivePage,
  onLogout,
  pageTitle,
  children,
}) {
  return (
    <div className="pos-layout">
      <Sidebar
        session={session}
        activePage={activePage}
        setActivePage={setActivePage}
        onLogout={onLogout}
      />

      <main className="pos-main">
        <Topbar title={pageTitle} session={session} />

        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}
