import { useEffect, useId, useRef, useState } from "react";
import "./PortalSidebar.css";

function PortalSidebar({ label, unified = false, children }) {
  const [menuOpen, setMenuOpen] = useState(false);

  const navigationId = useId();

  const toggleRef = useRef(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 1024px)");

    const handleViewportChange = (event) => {
      if (!event.matches) {
        setMenuOpen(false);
      }
    };

    mediaQuery.addEventListener("change", handleViewportChange);

    return () => {
      mediaQuery.removeEventListener("change", handleViewportChange);
    };
  }, []);

  const closeMenu = () => {
    setMenuOpen(false);
    toggleRef.current?.focus();
  };

  const handleNavigationClick = (event) => {
    if (menuOpen && event.target.closest?.("a, button")) {
      closeMenu();
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape" && menuOpen) {
      event.preventDefault();
      closeMenu();
    }
  };

  const sidebarClassName = [
    "sidebar",
    unified ? "unified-sidebar" : "",
    "portal-responsive-sidebar",
    menuOpen ? "portal-sidebar-open" : ""
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <aside
      className={sidebarClassName}
      onKeyDown={handleKeyDown}
    >
      <h2>EventSphere</h2>

      <button
        ref={toggleRef}
        type="button"
        className="portal-sidebar-toggle"
        aria-label={
          menuOpen
            ? "Close navigation menu"
            : "Open navigation menu"
        }
        aria-expanded={menuOpen}
        aria-controls={navigationId}
        onClick={() => setMenuOpen((previous) => !previous)}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          {menuOpen ? (
            <>
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </>
          ) : (
            <>
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </>
          )}
        </svg>

        <span>{menuOpen ? "Close" : "Menu"}</span>
      </button>

      <p className="sidebar-label">MAIN MENU</p>

      <nav
        id={navigationId}
        aria-label={label}
        className="portal-sidebar-nav"
        onClick={handleNavigationClick}
      >
        {children}
      </nav>
    </aside>
  );
}

export default PortalSidebar;