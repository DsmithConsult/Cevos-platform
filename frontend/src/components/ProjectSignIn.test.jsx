// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import ProjectSignIn from "./ProjectSignIn";
import { completeMfa, recoverMfa, signIn } from "../services/api";

vi.mock("../services/api", () => ({ signIn: vi.fn(), completeMfa: vi.fn(), recoverMfa: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("signs in and clears the password from the form", async () => {
  const session = { accessToken: "test-token", userId: "user-1", expiresAt: "2099-01-01T00:00:00Z" };
  signIn.mockResolvedValue(session);
  const onSignIn = vi.fn();
  render(<ProjectSignIn authenticated={false} onSignIn={onSignIn} />);
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "engineer" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(onSignIn).toHaveBeenCalledWith(session));
  expect(screen.getByLabelText("Password").value).toBe("");
});

test("shows failed sign-in without retaining the password", async () => {
  signIn.mockRejectedValue(new Error("Sign-in failed."));
  render(<ProjectSignIn authenticated={false} onSignIn={() => {}} />);
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "engineer" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("Sign-in failed."));
  expect(screen.getByLabelText("Password").value).toBe("");
});

test("enrollment requires verification and acknowledgement of recovery codes before sign-in", async () => {
  const challenge = { status: "mfa_enrollment_required", challengeToken: "challenge", setupKey: "SETUPKEY" };
  const recoveryCodes = Array.from({ length: 10 }, (_, index) => `recovery-${index}`);
  const session = { accessToken: "token", userId: "user-1", expiresAt: "2099-01-01T00:00:00Z", recoveryCodes };
  signIn.mockResolvedValue(challenge);
  completeMfa.mockResolvedValue(session);
  const onSignIn = vi.fn();
  render(<ProjectSignIn authenticated={false} onSignIn={onSignIn} />);
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "engineer" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByText("SETUPKEY");
  expect(onSignIn).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Authenticator code"), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText("recovery-0");
  expect(completeMfa).toHaveBeenCalledWith("challenge", "123456");
  expect(onSignIn).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "I have saved my recovery codes" }));
  expect(onSignIn).toHaveBeenCalledWith({
    accessToken: "token", userId: "user-1", expiresAt: "2099-01-01T00:00:00Z",
  });
});

test("lost-device recovery requires a recovery code and begins replacement enrollment", async () => {
  signIn.mockResolvedValue({ status: "mfa_required", challengeToken: "login-challenge" });
  recoverMfa.mockResolvedValue({
    status: "mfa_enrollment_required", challengeToken: "replacement-challenge", setupKey: "NEWKEY",
  });
  render(<ProjectSignIn authenticated={false} onSignIn={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Username"), { target: { value: "engineer" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await screen.findByRole("heading", { name: "Verify your identity" });
  fireEvent.click(screen.getByRole("button", { name: "Use a recovery code" }));
  fireEvent.change(screen.getByLabelText("Recovery code"), { target: { value: "RECOVERY" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText("NEWKEY");
  expect(recoverMfa).toHaveBeenCalledWith("login-challenge", "RECOVERY");
  expect(screen.getByLabelText("Authenticator code").value).toBe("");
});
