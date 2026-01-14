// 파일: src/components/Navbar.jsx
import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import ThemeToggle from "./ThemeToggle.jsx";

export default function Navbar() {
  const { isLoggedIn, logout } = useAuth();
  const navigate = useNavigate();

  const onLogout = () => {
    logout();
    navigate("/");
  };

  return (
    <header className="navbar">
      <div className="nav-inner">
        <div className="nav-left">
          <NavLink to="/" className="brand">
            Ready to plan
          </NavLink>
        </div>

        <nav className="nav-right" aria-label="primary">
          <NavLink to="/mandalart" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            Mandalart
          </NavLink>

          <NavLink to="/todo" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
            To-do list
          </NavLink>

          {isLoggedIn ? (
            <button className="nav-link btn-link" onClick={onLogout}>
              Log out
            </button>
          ) : (
            <>
              <NavLink to="/login" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
                Log in
              </NavLink>
              <NavLink to="/signup" className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}>
                Sign up
              </NavLink>
            </>
          )}

          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
