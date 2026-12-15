const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";
let accessToken = null;

export function setAccessToken(token) {
  accessToken = token;
}

function requireSecureAuthenticationUrl() {
  const url = new URL(API_URL, globalThis.location?.href || "http://localhost");
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Project sign-in requires HTTPS except on localhost.");
  }
}

export async function signIn(userName, password) {
  requireSecureAuthenticationUrl();
  const response = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ userName, password }),
  });
  if (!response.ok) throw new Error("Sign-in failed. Check your credentials and try again.");
  return validateAuthenticationResponse(await response.json());
}

function validateAuthenticationResponse(result) {
  if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("Invalid sign-in response.");
  if (result?.status === "mfa_required" || result?.status === "mfa_enrollment_required") {
    if (!/^[0-9A-F]{64}$/.test(result.challengeToken)
      || (result.status === "mfa_enrollment_required" && !/^[A-Z2-7]{32}$/.test(result.setupKey))) {
      throw new Error("Invalid MFA response.");
    }
    return result;
  }
  if (typeof result.accessToken !== "string" || !result.accessToken
    || typeof result.userId !== "string" || !result.userId
    || typeof result.expiresAt !== "string" || !Number.isFinite(Date.parse(result.expiresAt))
    || Date.parse(result.expiresAt) <= Date.now()
    || (result.recoveryCodes != null && (!Array.isArray(result.recoveryCodes)
      || result.recoveryCodes.length !== 10
      || result.recoveryCodes.some((code) => !/^[0-9A-F]{32}$/.test(code))))) {
    throw new Error("Invalid sign-in response.");
  }
  return result;
}

async function submitMfa(path, challengeToken, code) {
  requireSecureAuthenticationUrl();
  const response = await fetch(`${API_URL}/auth/mfa/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challengeToken, code }),
  });
  if (!response.ok) throw new Error("MFA verification failed. Check the code or sign in again.");
  return validateAuthenticationResponse(await response.json());
}

export const completeMfa = (challengeToken, code) => submitMfa("complete", challengeToken, code);
export const recoverMfa = (challengeToken, code) => submitMfa("recover", challengeToken, code);

export async function getVehicles() {
  const pageSize = 100;
  const vehicles = [];
  let page = 1;
  let pageVehicles;
  do {
    const response = await fetch(`${API_URL}/vehicles?page=${page}&pageSize=${pageSize}`);
    if (!response.ok) {
      throw new Error(`Vehicle catalog request failed with ${response.status}`);
    }
    pageVehicles = await response.json();
    if (!Array.isArray(pageVehicles)) {
      throw new Error("Vehicle catalog response must be an array");
    }
    vehicles.push(...pageVehicles);
    page += 1;
  } while (pageVehicles.length === pageSize);

  return vehicles.map((vehicle) => ({
    id: vehicle.id ?? vehicle.aliases?.[0] ?? vehicle.canonicalId,
    legacyApiId: vehicle.id,
    canonicalId: vehicle.canonicalId,
    aliases: vehicle.aliases,
    year: vehicle.year,
    make: vehicle.make,
    model: vehicle.model,
    trim: vehicle.trim,
    drivetrain: vehicle.driveType,
    bodyStyle: vehicle.plannerHints?.bodyStyle?.value ?? vehicle.bodyStyle,
    vehicleType: vehicle.vehicleType,
    curbWeightLbs: vehicle.curbWeightLbs,
    payloadCapacityLbs: vehicle.specifications?.payloadCapacityLbs?.value ?? null,
    wheelbaseIn: vehicle.wheelbaseIn,
    lengthIn: vehicle.lengthIn,
    widthIn: vehicle.widthIn,
    heightIn: vehicle.heightIn,
    gvwrLbs: vehicle.gvwrLbs,
    frontAxleRatingLbs: vehicle.frontAxleRatingLbs,
    rearAxleRatingLbs: vehicle.rearAxleRatingLbs,
    cargoVolumeFt3: vehicle.cargoVolumeFt3,
    doorCount: vehicle.doorCount,
    seatingCapacity: vehicle.seatingCapacity,
    batteryLocation: vehicle.batteryLocation,
    motorLocation: vehicle.motorLocation,
    electronicsLocation: vehicle.electronicsLocation,
    thermalSystemLocation: vehicle.thermalSystemLocation,
    batteryPackagingScore: vehicle.plannerHints?.batteryPackagingScore?.value ?? null,
    motorPackagingScore: vehicle.plannerHints?.motorPackagingScore?.value ?? null,
    conversionDifficulty: vehicle.plannerHints?.conversionDifficulty?.value ?? null,
    recommendedBattery: vehicle.plannerHints?.recommendedBattery?.value ?? null,
    recommendedMotor: vehicle.plannerHints?.recommendedMotor?.value ?? null,
    estimatedRange: vehicle.plannerHints?.estimatedRange?.value ?? null,
    suitabilityScore: vehicle.plannerHints?.suitabilityScore?.value ?? null,
    specifications: vehicle.specifications,
    identityProvenance: vehicle.identityProvenance,
    plannerHints: vehicle.plannerHints,
    migrationNotes: vehicle.migrationNotes,
  }));
}

export async function getBatteries() {
  const response = await fetch(`${API_URL}/batteries`);

  return await response.json();
}

export async function getMotors() {
  const response = await fetch(`${API_URL}/motors`);

  return await response.json();
}

async function projectRequest(path, options) {
  const response = await fetch(`${API_URL}/projects${path}`, {
    ...options,
    headers: {
      ...options.headers,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Project request failed with ${response.status}: ${body}`);
  }
  if (response.status === 204) return null;
  return response.json();
}

const toProjectRequest = (project) => ({
  name: project.name,
  status: project.status,
  vehicleId: project.vehicleId,
  batteryId: project.batteryId,
  motorId: project.motorId,
  range: project.range ?? project.estimatedRangeMiles ?? null,
  cost: project.cost ?? null,
  battery: project.battery ?? null,
  motor: project.motor ?? null,
  power: project.power ?? null,
  torque: project.torque ?? null,
  readinessScore: project.readinessScore ?? null,
  projectUid: project.projectUid ?? null,
  revision: project.revision ?? null,
  revisionId: project.revisionId ?? null,
  createdAt: project.createdAt ?? null,
  updatedAt: project.updatedAt ?? null,
  expectedRevision: project.expectedRevision ?? (project.apiId ? project.revision : null),
  legacyProjectId: project.projectUid ?? String(project.id ?? ""),
  projectData: project,
});

const fromProjectResponse = (saved) => ({
  ...(saved.projectData || {}),
  id: saved.id,
  apiId: saved.id,
  projectUid: saved.projectUid,
  revision: saved.revision,
  revisionId: saved.revisionId,
  revisionHistory: (saved.revisionHistory || []).map((version) => ({
    ...version,
    changes: version.changes,
    snapshot: version.snapshot,
  })),
  createdAt: saved.createdAt,
  updatedAt: saved.updatedAt,
});

export async function getProjects() {
  const projects = await projectRequest("", { method: "GET" });
  if (!Array.isArray(projects)) throw new Error("Project list response must be an array.");
  return projects.map((project) => ({
    ...project,
    apiId: project.id,
    id: project.id,
  }));
}

export async function getProject(id) {
  const project = await projectRequest(`/${encodeURIComponent(id)}`, { method: "GET" });
  return fromProjectResponse(project);
}

export async function getProjectVersions(id) {
  const versions = await projectRequest(`/${encodeURIComponent(id)}/versions`, { method: "GET" });
  if (!Array.isArray(versions)) throw new Error("Project version response must be an array.");
  return versions;
}

export async function saveProject(project) {
  const apiId = project.apiId;
  const saved = await projectRequest(apiId ? `/${encodeURIComponent(apiId)}` : "", {
    method: apiId ? "PUT" : "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(toProjectRequest(project))
  });
  return fromProjectResponse(saved);
}

export async function importLegacyProject(project) {
  const imported = await projectRequest("/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(toProjectRequest(project)),
  });
  return fromProjectResponse(imported);
}

export async function importLegacyProjects(projects, shouldContinue = () => true) {
  if (!Array.isArray(projects)) throw new TypeError("Legacy projects must be supplied as an array.");
  const imported = [];
  for (const project of projects) {
    if (!shouldContinue()) throw new Error("Session changed during import.");
    imported.push(await importLegacyProject(project));
  }
  return imported;
}

export async function deleteProject(id) {
  await projectRequest(`/${encodeURIComponent(id)}`, { method: "DELETE" });
}
