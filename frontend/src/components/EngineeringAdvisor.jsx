export default function EngineeringAdvisor({
  assessment,
  estimatedRange = 0,
  estimatedCost = 0,
  vehicle,
  engineeringInputs = {},
  onEngineeringInputChange = () => {},
}) {
  const vehicleIdentifier = String(vehicle?.canonicalId || vehicle?.id || "").toLowerCase();
  const isQx60 = vehicleIdentifier === "infiniti-qx60-2017" || vehicleIdentifier === "qx60";
  const currentAssessment = assessment || {
    label: "Incomplete configuration",
    disclaimer: "Preliminary screening only. This is not engineering validation or approval.",
    findings: ["Select a vehicle, battery, and motor to run preliminary screening."],
    basis: [],
    notAssessed: [],
    nextSteps: [],
  };
  const evidenceFields = [
    {
      group: "Vehicle documentation",
      fields: [
        ["vehicleBuildEvidenceReference", "Exact trim/grade and OEM build source", "Record document title, page, or URL that identifies the exact vehicle configuration."],
        ["vehicleRatingEvidenceReference", "Certification label evidence reference", "Record the label photo/file reference used for GVWR and front/rear GAWR."],
      ],
    },
    {
      group: "Axle measurement record",
      fields: [
        ["measuredRearAxleScaleWeightLb", "Measured rear axle scale reading (lb; collection only)", "The existing weight-balance calculation does not use this entry. Enter the matching front reading in Weight-Balance Planning.", "number"],
        ["axleScaleEvidenceReference", "Scale ticket / equipment reference", "Record the scale ticket or equipment identifier and measurement date."],
      ],
    },
    {
      group: "Battery identification",
      fields: [
        ["batteryPartNumber", "Exact battery supplier part number", "Do not use the generic 95 kWh catalog label as a supplier part number."],
        ["batteryEvidenceReference", "Battery datasheet / drawing reference", "Record supplier document title, revision, page, or URL."],
      ],
    },
    {
      group: "Motor and inverter identification (optional)",
      fields: [
        ["motorPartNumber", "Exact motor supplier part number", "Record the exact product identifier; supplier name alone is not sufficient."],
        ["motorEvidenceReference", "Motor datasheet / drawing reference", "Record supplier document title, revision, page, or URL."],
        ["inverterPartNumber", "Exact inverter supplier part number", "Keep inverter identity separate from the motor."],
        ["inverterEvidenceReference", "Inverter datasheet / drawing reference", "Record supplier document title, revision, page, or URL."],
        ["inverterDatasheetUrl", "Inverter datasheet URL", "Record the controlled supplier document URL; it remains unverified."],
        ["inverterDocumentRevision", "Inverter document revision", "Record the supplier document revision or issue date."],
      ],
    },
  ];

  const renderEvidenceField = ([field, label, help, type = "text"]) => (
    <label key={field} htmlFor={`engineering-evidence-${field}`}>
      {label}
      <input
        id={`engineering-evidence-${field}`}
        type={type}
        min={type === "number" ? "0" : undefined}
        step={type === "number" ? "any" : undefined}
        value={engineeringInputs[field] ?? ""}
        onChange={(event) => onEngineeringInputChange(field, event.target.value)}
      />
      <span>{help}</span>
    </label>
  );

  return (
    <section className="engineering-advisor">
      <div className="engineering-advisor-header">
        <div>
          <p className="vehicle-details-eyebrow">Preliminary Review</p>
          <h2>Compatibility Screening</h2>
        </div>
        <strong>{currentAssessment.label}</strong>
      </div>

      <div className="advisor-recommendations">
        <h3>Screening classification</h3>
        <p><strong>{currentAssessment.label}</strong></p>
        <p>{currentAssessment.explanation || "Select a vehicle, battery, and motor to begin vehicle-specific screening."}</p>
        <p>{currentAssessment.disclaimer}</p>
        <details>
          <summary>Record qualified engineering review status</summary>
          <p>
            Review status and notes are user-entered and not independently verified. Structural and
            high-voltage integration require qualified engineering review regardless of classification.
            C-EVOS does not generate or transmit ECU or CAN commands.
          </p>
          {[
            ["structuralReview", "Structural and suspension review"],
            ["highVoltageReview", "High-voltage architecture review"],
            ["networkReview", "Vehicle network and ECU integration review"],
          ].map(([field, label]) => (
            <label key={field}>
              {label}
              <select
                aria-label={label}
                value={engineeringInputs[field] || "not-reviewed"}
                onChange={(event) => onEngineeringInputChange(field, event.target.value)}
              >
                <option value="not-reviewed">Not documented</option>
                <option value="engineer-reviewed">Qualified engineer review documented</option>
                <option value="concern">Concern identified / further work required</option>
              </select>
            </label>
          ))}
          <label>
            Qualified reviewer name
            <input
              aria-label="Qualified reviewer name"
              value={engineeringInputs.qualifiedReviewer || ""}
              onChange={(event) => onEngineeringInputChange("qualifiedReviewer", event.target.value)}
            />
          </label>
          <label>
            Engineering review notes
            <textarea
              aria-label="Engineering review notes"
              value={engineeringInputs.reviewNotes || ""}
              onChange={(event) => onEngineeringInputChange("reviewNotes", event.target.value)}
            />
          </label>
        </details>
        <details className="advisor-evidence-collection">
          <summary>{isQx60 ? "Collect QX60 evidence" : "Collect vehicle and component evidence"}</summary>
          <p>
            These references and notes are user-entered and saved with the project when it is saved.
            They do not verify specifications, change checklist status or readiness, or feed calculations.
            Enter numeric ratings and the front axle reading in Weight-Balance Planning.
          </p>
          {isQx60 && (
            <div className="advisor-qx60-source-note">
              <p>
                The legacy curb-weight entries conflict (4,385 lb and 4,420 lb). The public 2017
                press-kit table lists 4,383 lb and 4,519 lb configurations, but the retrieved table
                headings were not available to confirm which applies to this vehicle. Its listed
                GVWR is 5,985 lb versus 5,986 lb in the legacy catalog. Use the actual vehicle
                certification label and confirm the exact grade before entering rating values.
              </p>
              <ul>
                <li>
                  <a
                    href="https://usa.infinitinews.com/en-US/releases/release-096e1dedb5c3424a8f1f43482f3336ee-us-2017-infiniti-qx60-press-kit"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    2017 INFINITI QX60 Press Kit
                  </a>
                </li>
                <li>
                  <a
                    href="https://www.infinitiusa.com/content/dam/Infiniti/US/manuals_guides/qx60/2017/2017-infiniti-qx60-owner-manual.pdf"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    2017 INFINITI QX60 Owner&apos;s Manual
                  </a>
                </li>
              </ul>
            </div>
          )}
          {evidenceFields.map(({ group, fields }) => (
            <fieldset className="advisor-evidence-group" key={group}>
              <legend>{group}</legend>
              <div className="advisor-evidence-fields">
                {fields.map(renderEvidenceField)}
              </div>
            </fieldset>
          ))}
          <label htmlFor="engineering-evidence-axle-scale-condition">
            Vehicle condition during weighing
            <textarea
              id="engineering-evidence-axle-scale-condition"
              value={engineeringInputs.axleScaleCondition ?? ""}
              onChange={(event) => onEngineeringInputChange("axleScaleCondition", event.target.value)}
            />
            <span>Record fuel/charge, occupants, cargo, and installed or removed components.</span>
          </label>
        </details>
        <p className="advisor-context">
          Build context: {estimatedRange == null
            ? "Additional range inputs required"
            : `${estimatedRange} miles estimated range`}
          {" · "}
          {estimatedCost === null
            ? "Additional cost inputs required"
            : `$${Number(estimatedCost).toLocaleString()} estimated cost`}
        </p>
      </div>
    </section>
  );
}
