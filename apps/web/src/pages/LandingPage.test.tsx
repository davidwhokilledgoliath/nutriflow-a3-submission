import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LandingPage } from "./LandingPage";

const useAuth = vi.hoisted(() => vi.fn());
vi.mock("../auth/AuthProvider", () => ({ useAuth }));
afterEach(cleanup);

describe("LandingPage", () => {
  it("presents the product value and a registration action", () => {
    useAuth.mockReturnValue({ user: null, loading: false });
    render(<MemoryRouter><LandingPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: /conta o que comeste/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /começar gratuitamente/i })).toHaveAttribute("href", "/register");
    expect(screen.getByText(/tu tens sempre a última palavra/i)).toBeInTheDocument();
  });

  it("shows the public page without account actions while checking the session, then links to the dashboard", () => {
    useAuth.mockReturnValue({ user: null, loading: true });
    const { rerender } = render(<MemoryRouter><LandingPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { name: /conta o que comeste/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /entrar|criar conta|começar gratuitamente|ir ao dashboard/i })).toBeNull();
    useAuth.mockReturnValue({ user: { id: "a-user" }, loading: false });
    rerender(<MemoryRouter><LandingPage /></MemoryRouter>);
    expect(screen.queryByRole("link", { name: /entrar|criar conta|começar gratuitamente/i })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Ir ao dashboard" }).map((link) => link.getAttribute("href"))).toEqual(["/app", "/app"]);
  });
});

