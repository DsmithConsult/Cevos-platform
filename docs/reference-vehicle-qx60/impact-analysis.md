# Repository Impact Analysis

## Critical impact records

| Field | Affected files/systems | Risk | Downstream impact |
|---|---|---|---|
| Target VIN/build/grade | `data/vehicles.json`, `vehicles.js`, `projectConfiguration.js`, `EngineeringCompletion.jsx`, traceability | Critical | Wrong grade or drivetrain can apply the wrong weight, ratings, dimensions, and retrofit constraints. |
| Curb weight | `data/vehicles.json`, `infiniti-qx60-2017.json`, `vehicles.js`, `engineeringCompletionEvidence.js`, W/B, reports | Critical | Changes baseline vehicle mass and estimated axle/GVWR loads. |
| GVWR | Vehicle catalog, compatibility, W/B, reports | Critical | An incorrect rating can hide an overload or create a false conflict. |
| Front/rear GAWR | Vehicle catalog, W/B, compatibility, reports | Critical | Axle-load conclusions and front/rear capacity comparisons can be wrong. |
| Physical axle readings | `WeightBalanceAnalysis.jsx`, `weightBalance.js`, `EngineeringAdvisor.jsx`, reports | Critical | Every static axle-load result depends on measurement quality and condition. |
| Wheelbase | Catalog, W/B, compatibility, reports | High/Critical for calculations | Alters the moment arm for every removed/added mass. |
| Length/width/height | Catalog/detail cards, compatibility context, packaging diagram | Medium/High | Wrong dimensions can misstate available geometry or route clearances. |
| Cargo volume | Catalog/detail card and reports | Medium | Can misstate usable planning capacity and seating configuration. |
| Battery SKU, usable capacity, mass, dimensions | Battery catalog/configuration, range, cost, W/B, compatibility | Critical | Controls nominal/usable energy, mass, fit, range, and price. |
| Battery voltage/current/thermal/BMS | Battery configuration, compatibility, engineering review | Critical | Electrical, charging, thermal, and fault-interface decisions may be invalid. |
| Motor power/torque/mass/cooling | Motor catalog, compatibility, W/B, range, report | Critical/High | Misstates powertrain load, mass, thermal needs, and range efficiency. |
| Inverter identity/limits/interfaces/mass | BOM, W/B, compatibility, review, report | Critical | HV integration, cooling, CAN/interface review, and axle moments remain unknown. |
| Battery envelope/mounting | Workhorse comparison, compatibility, packaging diagram | Critical | A 3D fit, mounting, crash, service, or roadworthy conclusion cannot be established. |
| Removed drivetrain mass/position | W/B, compatibility, reports | Critical | Incorrect removal assumptions alter both axle-load estimates. |
| Range consumption and usable capacity | Range calculator, reports, readiness | High | Expected/low/high range is not a validated duty-cycle result. |
| Cost quotes/labor profile | Cost calculator, report, executive summary | High | The reported total can omit or duplicate work and is not a quote. |
| Engineer review records | Advisor, completion, readiness, report | Critical | User-attested status is not independent approval or safety validation. |

## Cross-system impact summary

- **Vehicle Catalog:** values feed identity, detail cards, class inference, legacy hints, and reports.
- **Compatibility Review:** uses vehicle, battery, motor, location, dimensions, ratings, and review status.
- **W/B Planning:** is directly sensitive to curb mass, front scale weight, wheelbase, GAWR/GVWR, removed and added masses, and positions.
- **Range Analysis:** requires usable capacity and consumption evidence; catalog range is a separate legacy proxy.
- **Cost Analysis:** uses catalog seed prices and user-entered/labor data; incomplete inputs remain incomplete, not zero.
- **Engineering Completion:** is a separate manual checklist and does not alter catalog or calculation values.
- **Engineering Traceability:** tracks evidence references and coverage without independently validating engineering conclusions.
- **Reports:** reproduce values and assumptions; PDF/report disclaimers do not make legacy values verified.
