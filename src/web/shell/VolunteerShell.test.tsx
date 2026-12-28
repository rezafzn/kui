import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { VolunteerShell } from "./VolunteerShell";

const pathname = vi.hoisted(() => ({ current: "/" }));

vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));
vi.mock("./logo.png", () => ({ default: { src: "/logo.png", width: 40, height: 40 } }));

afterEach(cleanup);

test("VolunteerShell composes header, volunteer sidebar, and main content", () => {
  pathname.current = "/tasks";
  const { container } = render(
    <VolunteerShell
      date="Monday, 28 December 2026"
      user={{ name: "Alya", role: "Volunteer", username: "alya.kui", division: "media" }}
      accountMenu={<button type="button">Sign out</button>}
      padding="wide"
      search={<div data-testid="volunteer-search">Find</div>}
    >
      <h1>Volunteer dashboard</h1>
    </VolunteerShell>,
  );

  const header = container.querySelector("header");
  const sidebar = container.querySelector("aside");
  expect(container.querySelector('[data-shell="app-shell"]')).not.toBeNull();
  expect(header).not.toBeNull();
  expect(sidebar).not.toBeNull();
  expect(screen.getByText("International Office Volunteer Team KPI Dashboard")).toBeDefined();
  expect(screen.getByText("Monday, 28 December 2026")).toBeDefined();
  expect(screen.getByRole("button", { name: "Account" })).toBeDefined();
  if (header !== null) {
    expect(within(header).getByText("Alya")).toBeDefined();
    expect(within(header).getByText("Volunteer · alya.kui")).toBeDefined();
  }
  if (sidebar !== null) {
    expect(within(sidebar).getByText("Alya")).toBeDefined();
    expect(within(sidebar).getByText("Volunteer")).toBeDefined();
    expect(within(sidebar).getByTestId("volunteer-search")).toBeDefined();
  }
  expect(screen.getByRole("heading", { name: "Volunteer dashboard" })).toBeDefined();

  const current = screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
  expect(current.map((link) => link.textContent)).toEqual(["Task"]);
});
