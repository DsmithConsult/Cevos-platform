
import { useMemo, useState } from "react";
import {
  createGroundReferencedMeasurementRegister,
} from "../services/groundReferencedMeasurements.js";

const CSV_COLUMNS = [
  "pointId",
  "xMm",
  "yMm",
  "zMm",
  "measurementMethod",
  "source",
  "uncertaintyMm",
  "verificationStatus",
];

function parseCsvLine(line) {
  const values = [];
  let value = "";
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === '"' && line[i + 1] === '"' && quoted) {
      value += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      values.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }

  values.push(value.trim());
  return values;
}

function validateMeasurement(point, existingIds = []) {
  const errors = [];

  if (!point.pointId) errors.push("Measurement point ID is required.");

  if (existingIds.includes(point.pointId)) {
    errors.push("This measurement point already exists in the register.");
  }

  for (const key of ["xMm", "yMm", "zMm"]) {
    if (point[key] === "" || point[key] === null || point[key] === undefined) {
      errors.push(`${key} is required.`);
    } else if (!Number.isFinite(Number(point[key]))) {
      errors.push(`${key} must be a valid number.`);
    }
  }

  if (!point.measurementMethod?.trim()) {
    errors.push("Measurement method is required.");
  }

  if (!point.source?.trim()) {
    errors.push("Measurement source is required.");
  }

  if (
    point.uncertaintyMm === "" ||
    !Number.isFinite(Number(point.uncertaintyMm)) ||
    Number(point.uncertaintyMm) < 0
  ) {
    errors.push("Uncertainty must be a non-negative number.");
  }

  return errors;
}

export default function GroundReferencedMeasurementWorkspace() {
  const initialRegister = useMemo(
    () => createGroundReferencedMeasurementRegister(),
    [],
  );

  const [points, setPoints] = useState(
    initialRegister.measurementPoints,
  );
  const [selectedPointId, setSelectedPointId] = useState(
    "front-underbody-reference",
  );
  const [form, setForm] = useState({
    xMm: "",
    yMm: "",
    zMm: "",
    measurementMethod: "Physical measurement",
    source: "",
    uncertaintyMm: "",
  });
  const [csvPreview, setCsvPreview] = useState([]);
  const [csvErrors, setCsvErrors] = useState([]);
  const [message, setMessage] = useState("");

  const selectedPoint = points.find(
    (point) => point.id === selectedPointId,
  );

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function saveMeasurement(event) {
    event.preventDefault();

    if (!selectedPoint) return;

    const candidate = {
      ...selectedPoint,
      coordinates: {
        xMm: Number(form.xMm),
        yMm: Number(form.yMm),
        zMm: Number(form.zMm),
      },
      measurementMethod: form.measurementMethod,
      source: form.source.trim(),
      uncertaintyMm: Number(form.uncertaintyMm),
      verificationStatus: "Recorded; awaiting verification",
    };

    const errors = validateMeasurement(
      {
        pointId: selectedPoint.id,
        ...form,
      },
    );

    if (errors.length) {
      setMessage(errors.join(" "));
      return;
    }

    setPoints((current) =>
      current.map((point) =>
        point.id === selectedPointId ? candidate : point,
      ),
    );

    setMessage("Measurement recorded locally. Verification is still pending.");
  }

  async function handleCsvFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setCsvErrors([]);
    setCsvPreview([]);
    setMessage("");

    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .filter((line) => line.trim());

      if (lines.length < 2) {
        throw new Error("CSV must contain a header and at least one data row.");
      }

      const headers = parseCsvLine(lines[0]);
      const missingColumns = CSV_COLUMNS.filter(
        (column) => !headers.includes(column),
      );

      if (missingColumns.length) {
        throw new Error(
          `Missing CSV columns: ${missingColumns.join(", ")}`,
        );
      }

      const allowedIds = points
  .filter((point) => !point.originReference)
  .map((point) => point.id);
      const importedIds = new Set();
      const preview = [];
      const errors = [];

      lines.slice(1).forEach((line, index) => {
        const values = parseCsvLine(line);
        const row = Object.fromEntries(
          headers.map((header, columnIndex) => [
            header,
            values[columnIndex] ?? "",
          ]),
        );

        const point = {
          pointId: row.pointId,
          xMm: row.xMm,
          yMm: row.yMm,
          zMm: row.zMm,
          measurementMethod: row.measurementMethod,
          source: row.source,
          uncertaintyMm: row.uncertaintyMm,
          verificationStatus: row.verificationStatus,
        };

        const rowErrors = [
  ...(!allowedIds.includes(point.pointId)
    ? ["Unknown or protected measurement point ID."]
    : []),
  ...validateMeasurement(point, [...importedIds]),
];
        if (rowErrors.length) {
          errors.push(`Row ${index + 2}: ${rowErrors.join(" ")}`);
        } else {
          importedIds.add(point.pointId);
          preview.push(point);
        }
      });

      setCsvPreview(preview);
      setCsvErrors(errors);

      if (!preview.length && !errors.length) {
        setMessage("No measurement rows were found.");
      }
    } catch (error) {
      setCsvErrors([error.message]);
    }

    event.target.value = "";
  }

  function commitCsvImport() {
    if (!csvPreview.length || csvErrors.length) return;

    setPoints((current) =>
      current.map((point) => {
        const imported = csvPreview.find(
          (item) => item.pointId === point.id,
        );

        if (!imported) return point;

        return {
          ...point,
          coordinates: {
            xMm: Number(imported.xMm),
            yMm: Number(imported.yMm),
            zMm: Number(imported.zMm),
          },
          measurementMethod: imported.measurementMethod,
          source: imported.source,
          uncertaintyMm: Number(imported.uncertaintyMm),
          verificationStatus: "Imported; awaiting verification",
        };
      }),
    );

    setMessage(`${csvPreview.length} measurements imported locally.`);
    setCsvPreview([]);
  }

  function downloadRegister() {
    const register = {
      ...initialRegister,
      measurementPoints: points,
      physicalMeasurementStatus: (() => {
  const measuredPoints = points.filter(
    (point) =>
      !point.originReference &&
      point.coordinates.xMm !== null,
  );

  if (measuredPoints.length === 0) {
    return "Not yet measured";
  }

  if (measuredPoints.length < points.length - 1) {
    return "Partially recorded; verification pending";
  }

  return "Recorded; verification status requires review";
})(),
    };
    const blob = new Blob(
      [JSON.stringify(register, null, 2)],
      { type: "application/json" },
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "CEVOS-QX60-ground-measurement-register.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  const recordedCount = points.filter(
  (point) =>
    !point.originReference &&
    point.coordinates.xMm !== null,
).length;

  return (
    <section className="space-y-6 rounded-xl border border-gray-200 p-5">
      <header>
        <h2 className="text-xl font-semibold">
          QX60 Measurement Capture
        </h2>
        <p className="text-sm text-gray-500">
          2017 Infiniti QX60 AWD · Coordinates in millimeters
        </p>
        <p className="mt-2 text-sm">
          {recordedCount} of {points.length} measurement points recorded
        </p>
      </header>

      <div>
        <label className="mb-2 block text-sm font-medium">
          Measurement point
        </label>
        <select
          className="w-full rounded-lg border p-2"
          value={selectedPointId}
          onChange={(event) => {
            setSelectedPointId(event.target.value);
            setMessage("");
          }}
        >
          {points.filter((point) => !point.originReference).map((point) => (
            <option key={point.id} value={point.id}>
              {point.name}
            </option>
          ))}
        </select>
      </div>

      <form onSubmit={saveMeasurement} className="space-y-4">
        <h3 className="font-semibold">Direct measurement entry</h3>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {["xMm", "yMm", "zMm"].map((field) => (
            <label key={field} className="text-sm">
              {field.replace("Mm", " (mm)").toUpperCase()}
              <input
                className="mt-1 w-full rounded-lg border p-2"
                type="number"
                step="any"
                value={form[field]}
                onChange={(event) =>
                  updateForm(field, event.target.value)
                }
                required
              />
            </label>
          ))}
        </div>

        <label className="block text-sm">
          Measurement method
          <input
            className="mt-1 w-full rounded-lg border p-2"
            value={form.measurementMethod}
            onChange={(event) =>
              updateForm("measurementMethod", event.target.value)
            }
            required
          />
        </label>

        <label className="block text-sm">
          Source / instrument
          <input
            className="mt-1 w-full rounded-lg border p-2"
            value={form.source}
            onChange={(event) =>
              updateForm("source", event.target.value)
            }
            placeholder="e.g. calibrated laser measurement"
            required
          />
        </label>

        <label className="block text-sm">
          Measurement uncertainty (mm)
          <input
            className="mt-1 w-full rounded-lg border p-2"
            type="number"
            min="0"
            step="any"
            value={form.uncertaintyMm}
            onChange={(event) =>
              updateForm("uncertaintyMm", event.target.value)
            }
            required
          />
        </label>

        <button
          className="rounded-lg bg-blue-600 px-4 py-2 text-white"
          type="submit"
        >
          Record measurement
        </button>
      </form>

      <div className="space-y-3 border-t pt-4">
        <h3 className="font-semibold">CSV measurement import</h3>
        <p className="text-sm text-gray-500">
          Required columns: {CSV_COLUMNS.join(", ")}
        </p>

        <input
          type="file"
          accept=".csv,text/csv"
          onChange={handleCsvFile}
        />

        {csvErrors.length > 0 && (
          <div className="rounded-lg border border-red-300 p-3 text-sm text-red-700">
            {csvErrors.map((error, index) => (
              <p key={index}>{error}</p>
            ))}
          </div>
        )}

        {csvPreview.length > 0 && (
          <div className="space-y-2 rounded-lg border p-3">
            <p className="font-medium">
              Preview: {csvPreview.length} valid rows
            </p>
            <p className="text-sm text-gray-500">
              No rows have been imported yet.
            </p>
            <button
              type="button"
              className="rounded-lg bg-blue-600 px-4 py-2 text-white"
              onClick={commitCsvImport}
              disabled={csvErrors.length > 0}
            >
              Confirm CSV import
            </button>
          </div>
        )}
      </div>

      {message && (
        <p className="rounded-lg bg-gray-100 p-3 text-sm" role="status">
          {message}
        </p>
      )}

      <button
        type="button"
        onClick={downloadRegister}
        className="rounded-lg border px-4 py-2"
      >
        Export measurement register JSON
      </button>

      <p className="text-xs text-gray-500">
        Measurements are held in this workspace session. Export the JSON
        register to preserve them. All new entries remain unverified.
      </p>
    </section>
  );
}
