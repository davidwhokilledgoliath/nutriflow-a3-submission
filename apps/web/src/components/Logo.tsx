import { Link } from "react-router-dom";

export function Logo() {
  return (
    <Link className="logo" to="/" aria-label="NutriFlow — início">
      <span className="logo-mark" aria-hidden="true">N</span>
      <span>NutriFlow</span>
    </Link>
  );
}

