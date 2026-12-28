import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { volunteerNav } from "./volunteerNav";
import { VolunteerSidebar } from "./VolunteerSidebar";

const pathname = vi.hoisted(() => ({ current: "/" }));

vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

afterEach(cleanup);

test("volunteerNav defines the four volunteer routes in PRD order", () => {
  expect(volunteerNav.map((entry) => ({ label: entry.label, href: entry.href, icon: entry.icon }))).toEqual([
    { label: "Homepage", href: "/", icon: "home" },
    { label: "Projects", href: "/projects", icon: "projects" },
    { label: "Task", href: "/tasks", icon: "task" },
    { label: "My Progress", href: "/my-progress", icon: "analytics" },
  ]);
});

test("without entries VolunteerSidebar shows the volunteer navigation in order", () => {
  pathname.current = "/";
  render(<VolunteerSidebar user={{ name: "Alya", role: "Volunteer" }} />);
  const links = screen.getAllByRole("link");
  expect(links.map((link) => link.textContent)).toEqual(["Homepage", "Projects", "Task", "My Progress"]);
  expect(
    links.filter((link) => link.getAttribute("aria-current") === "page").map((link) => link.textContent),
  ).toEqual(["Homepage"]);
});

test("VolunteerSidebar marks the active entry for nested and progress paths", () => {
  pathname.current = "/my-progress";
  render(<VolunteerSidebar user={{ name: "Alya", role: "Volunteer" }} />);
  const current = screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
  expect(current.map((link) => link.textContent)).toEqual(["My Progress"]);
});

test("VolunteerSidebar renders user profile at the bottom along with optional slots", () => {
  pathname.current = "/projects/batavia-camp";
  const { container } = render(
    <VolunteerSidebar
      user={{ name: "Alya", role: "Volunteer" }}
      search={<div data-testid="search-slot">Search</div>}
      userAction={<button type="button">Action</button>}
    />,
  );
  const sidebar = container.querySelector("aside");
  expect(sidebar?.lastElementChild?.getAttribute("data-shell")).toBe("user-profile");
  expect(screen.getByText("Alya")).toBeDefined();
  expect(screen.getByText("Volunteer")).toBeDefined();
  expect(screen.getByTestId("search-slot")).toBeDefined();
  expect(screen.getByRole("button", { name: "Action" })).toBeDefined();
  const current = screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
  expect(current.map((link) => link.textContent)).toEqual(["Projects"]);
});
