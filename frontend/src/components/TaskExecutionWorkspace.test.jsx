// @vitest-environment jsdom
import React, { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import TaskExecutionWorkspace from "./TaskExecutionWorkspace";
import {
  createDefaultConversionTasks,
  updateConversionTaskRecord,
} from "../services/conversionPackagePlanning";

afterEach(cleanup);

function Harness() {
  const [tasks, setTasks] = useState(() => createDefaultConversionTasks().map((task, index) => (
    index === 0
      ? { ...task, status: "Blocked", owner: "Alex", dueDate: "2026-12-10", dependency: "task-documentation-collection" }
      : task
  )));
  return React.createElement(TaskExecutionWorkspace, {
    tasks,
    evidenceRecords: [{ evidenceId: "ev-1", requirementId: "vehicle-build", source: { locator: "doc:vin" } }],
    bom: [{ id: "vehicle", category: "Vehicle", item: "2017 Nissan QX60", classification: "Selected" }],
    readiness: { currentStage: "Research Phase", nextStage: "Vehicle Located" },
    blockers: [{ id: "task-vehicle-acquisition", source: "Tasks", title: "Vehicle Acquisition", reason: "Donor vehicle not located", requiredAction: "Identify a donor" }],
    onUpdateTask: (taskId, field, value) => setTasks((current) => updateConversionTaskRecord(current, taskId, { [field]: value })),
    onAddTask: (categoryId) => setTasks((current) => [...current, {
      id: `task-added-${current.length}`,
      title: "Added execution task",
      categoryId,
      status: "Not Started",
      owner: "",
      dueDate: "",
      priority: "Medium",
      dependency: "",
      linkedEvidenceId: "",
      linkedBomItemId: "",
      required: false,
    }]),
    onRemoveTask: (taskId) => setTasks((current) => current.filter((task) => task.id !== taskId)),
  });
}

test("renders task execution counts, blockers, dependency, and filters", () => {
  render(React.createElement(Harness));

  expect(screen.getByRole("heading", { name: "Task Execution Workspace" })).toBeTruthy();
  expect(screen.getByText("Task blockers")).toBeTruthy();
  expect(screen.getAllByLabelText(/dependency$/).length).toBeGreaterThan(0);

  fireEvent.change(screen.getByLabelText("Filter tasks by status"), {
    target: { value: "Blocked" },
  });
  expect(screen.getAllByLabelText(/execution status$/)[0].value).toBe("Blocked");
  expect(screen.queryByText("Documentation Collection", { selector: "h3" })).toBeNull();
});

test("shows concrete donor survey tasks and evidence links", () => {
  render(React.createElement(Harness));

  fireEvent.change(screen.getByLabelText("Filter tasks by category"), {
    target: { value: "donor-survey" },
  });

  expect(screen.getByRole("heading", { name: "Donor Survey" })).toBeTruthy();
  expect(screen.getByText("Identify target VIN and build configuration", { selector: "strong" })).toBeTruthy();
  expect(screen.getByText("Survey packaging datums, boundaries, and mounting interfaces", { selector: "strong" })).toBeTruthy();
});

test("updates status, linked evidence, and adds/removes project tasks", () => {
  render(React.createElement(Harness));

  fireEvent.change(screen.getAllByLabelText(/execution status$/)[0], {
    target: { value: "In Progress" },
  });
  expect(screen.getAllByLabelText(/execution status$/)[0].value).toBe("In Progress");

  fireEvent.change(screen.getAllByLabelText(/linked evidence$/)[0], {
    target: { value: "ev-1" },
  });
  expect(screen.getAllByLabelText(/linked evidence$/)[0].value).toBe("ev-1");

  fireEvent.click(screen.getByRole("button", { name: "Add task" }));
  expect(screen.getByText("Added execution task", { selector: "strong" })).toBeTruthy();

  fireEvent.click(screen.getAllByRole("button", { name: "Remove task" }).at(-1));
  expect(screen.queryByText("Added execution task", { selector: "strong" })).toBeNull();
});
