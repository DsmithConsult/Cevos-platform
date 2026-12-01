// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

vi.mock("../services/api", () => ({
  getProjects: vi.fn(),
  getProject: vi.fn(),
  importLegacyProjects: vi.fn(),
  saveProject: vi.fn(),
  deleteProject: vi.fn(),
}));

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

test("API sessions do not expose or automatically import the browser-local project list", async () => {
  vi.stubEnv("VITE_PROJECT_PERSISTENCE", "postgres");
  window.localStorage.setItem("cevos-projects", JSON.stringify([{ id: "local", name: "Local build" }]));
  const api = await import("../services/api");
  api.getProjects.mockResolvedValue([{ id: 1, apiId: 1 }]);
  api.getProject.mockResolvedValue({ id: 1, apiId: 1, name: "Private project" });
  const { default: useProjectManagement } = await import("./useProjectManagement");
  const session = { accessToken: "token-1" };
  const { result, rerender } = renderHook(({ auth }) => useProjectManagement(auth), {
    initialProps: { auth: null },
  });
  expect(result.current.projects).toEqual([]);
  expect(api.getProjects).not.toHaveBeenCalled();

  rerender({ auth: session });
  await waitFor(() => expect(result.current.apiReady).toBe(true));
  expect(result.current.projects[0].name).toBe("Private project");
  expect(api.importLegacyProjects).not.toHaveBeenCalled();
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].name).toBe("Local build");

  await act(async () => { rerender({ auth: null }); });
  expect(result.current.projects).toEqual([]);
  expect(result.current.apiReady).toBe(false);
  expect(JSON.parse(window.localStorage.getItem("cevos-projects"))[0].name).toBe("Local build");
});
