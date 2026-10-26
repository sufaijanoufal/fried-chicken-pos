
export default function Topbar({ title, session }) {
  return (
    <header className="topbar">
      <div>
        <h2>{title}</h2>
        <p>MFC Fried Chicken · Counter Management</p>
      </div>

      <div className="topbar-user">
        <span className="online-dot" />
        <span>{session.name}</span>
      </div>
    </header>
  );
}
