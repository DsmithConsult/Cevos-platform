// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import App from "./App.jsx";
import { setAccessToken, signIn } from "./services/api";

vi.mock("./services/api", () => ({
  getVehicles: () => new Promise(() => {}),
  setAccessToken: vi.fn(),
  signIn: vi.fn(),
  completeMfa: vi.fn(),
  recoverMfa: vi.fn(),
}));
vi.mock("./hooks/useProjectManagement", () => ({
  default: () => ({
    persistenceMode: "postgres",
    apiReady: true,
    projects: [],
    selectedSavedProjectId: "",
    selectedSavedProject: null,
    setSelectedSavedProjectId: vi.fn(),
    saveProject: vi.fn(),
    deleteProject: vi.fn(),
    clearProjects: vi.fn(),
    importLocalProjects: vi.fn(),
    localImportCount: 0,
  }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

test("expiry preserves the draft for the same user and requires confirmation to switch users", async () => {
  let loginCount = 0;
  signIn.mockImplementation(async (name) => ({
    accessToken: `token-${name}`,
    userId: name,
    expiresAt: new Date(Date.now() + (++loginCount <= 2 ? 1500 : 60000)).toISOString(),
  }));
  const confirm = vi.spyOn(window, "confirm");
  const login = async (name) => {
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: name } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(signIn).toHaveBeenLastCalledWith(name, "password"));
  };

  render(<App />);
  fireEvent.click(screen.getByText("Saved projects and shared project data"));
  await login("owner");
  await screen.findByRole("button", { name: "Sign out of project storage" });
  fireEvent.click(screen.getByRole("button", { name: "Load 2017 Infiniti QX60 (Crossover · 80 kWh)" }));
  expect(screen.getByRole("heading", { name: "Current Build" })).toBeTruthy();

  await screen.findByText(/Your session expired/, {}, { timeout: 5000 });
  expect(setAccessToken).toHaveBeenLastCalledWith(null);
  expect(screen.getByRole("heading", { name: "Current Build" })).toBeTruthy();
  await login("owner");
  await screen.findByRole("button", { name: "Sign out of project storage" });
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.getByRole("heading", { name: "Current Build" })).toBeTruthy();

  await screen.findByText(/Your session expired/, {}, { timeout: 5000 });
  confirm.mockReturnValueOnce(false).mockReturnValueOnce(true);
  await login("other");
  await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
  expect(screen.getByRole("heading", { name: "Current Build" })).toBeTruthy();
  expect(setAccessToken).toHaveBeenLastCalledWith(null);
  await login("other");
  await screen.findByRole("button", { name: "Sign out of project storage" });
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("heading", { name: "Current Build" })).toBeNull();
  expect(setAccessToken).toHaveBeenLastCalledWith("token-other");
}, 15000);
