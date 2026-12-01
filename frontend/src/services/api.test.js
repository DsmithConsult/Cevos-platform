import { afterEach, expect, test, vi } from "vitest";
import { completeMfa, importLegacyProjects, recoverMfa, saveProject, signIn } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("sign-in requires an identified user and a valid future expiration", async () => {
  const response = { accessToken: "token", userId: "user-1", expiresAt: "2099-01-01T00:00:00Z" };
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(response), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  expect(await signIn("engineer", "password")).toEqual(response);

  for (const invalid of [
    { ...response, userId: undefined },
    { ...response, expiresAt: "invalid" },
    { ...response, expiresAt: "2000-01-01T00:00:00Z" },
  ]) {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(invalid), { status: 200 }));
    await expect(signIn("engineer", "password")).rejects.toThrow("Invalid sign-in response.");
  }
});

test("MFA challenges and recovery responses are validated and sent to the MFA endpoints", async () => {
  const challenge = {
    status: "mfa_enrollment_required",
    challengeToken: "A".repeat(64),
    setupKey: "A".repeat(32),
  };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify(challenge), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ ...challenge, challengeToken: "bad" }), { status: 200 }))
    .mockResolvedValueOnce(new Response(JSON.stringify(challenge), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  expect(await signIn("engineer", "password")).toEqual(challenge);
  await expect(completeMfa(challenge.challengeToken, "123456")).rejects.toThrow("Invalid MFA response.");
  expect(await recoverMfa(challenge.challengeToken, "recovery")).toEqual(challenge);
  expect(fetchMock.mock.calls[2][0]).toBe("http://localhost:5000/api/auth/mfa/recover");
});

test("API save sends the complete project payload and maps durable revision metadata", async () => {
  const savedResponse = {
    id: 17,
    projectUid: "project-uid",
    revision: 3,
    revisionId: "revision-3",
    createdAt: "2026-11-20T12:00:00Z",
    updatedAt: "2026-11-20T13:00:00Z",
    projectData: {
      name: "QX60 build",
      engineeringTraceability: { schemaVersion: 1, records: [{ evidenceId: "evidence-1" }] },
    },
    revisionHistory: [{
      revision: 3,
      revisionId: "revision-3",
      savedAt: "2026-11-20T13:00:00Z",
      changeSummary: "Saved revision 3.",
      changes: [],
      snapshot: { name: "QX60 build" },
    }],
  };
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(savedResponse), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  }));
  vi.stubGlobal("fetch", fetchMock);

  const project = await saveProject({
    id: 17,
    apiId: 17,
    projectUid: "project-uid",
    revision: 2,
    name: "QX60 build",
    status: "Draft",
    vehicleId: "qx60",
    batteryId: "95kwh",
    motorId: "hyperdrive250",
    engineeringTraceability: { schemaVersion: 1, records: [{ evidenceId: "evidence-1" }] },
  });

  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toBe("http://localhost:5000/api/projects/17");
  expect(fetchMock.mock.calls[0][1].method).toBe("PUT");
  const request = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(request.expectedRevision).toBe(2);
  expect(request.projectData.engineeringTraceability.records[0].evidenceId).toBe("evidence-1");
  expect(project.id).toBe(17);
  expect(project.revision).toBe(3);
  expect(project.revisionHistory[0].snapshot.name).toBe("QX60 build");
});

test("legacy local projects are imported sequentially through the idempotent API route", async () => {
  const fetchMock = vi.fn(async (_url, options) => {
    const request = JSON.parse(options.body);
    return new Response(JSON.stringify({
      id: request.legacyProjectId === "legacy-1" ? 1 : 2,
      projectUid: request.legacyProjectId,
      revision: 1,
      revisionId: `revision-${request.legacyProjectId}`,
      projectData: request.projectData,
      revisionHistory: [],
    }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);

  const imported = await importLegacyProjects([
    {
      id: "legacy-1",
      name: "First legacy project",
      status: "Draft",
      vehicleId: "qx60",
      batteryId: "95kwh",
      motorId: "hyperdrive250",
      revisionHistory: [{ revision: 1, revisionId: "local-r1", snapshot: { name: "First" } }],
    },
    {
      id: "legacy-2",
      name: "Second legacy project",
      status: "Draft",
      vehicleId: "qx60",
      batteryId: "75kwh",
      motorId: "hyperdrive250",
    },
  ]);

  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "http://localhost:5000/api/projects/import",
    "http://localhost:5000/api/projects/import",
  ]);
  expect(imported.map((project) => project.projectUid)).toEqual(["legacy-1", "legacy-2"]);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).projectData.revisionHistory[0].revisionId)
    .toBe("local-r1");
});
