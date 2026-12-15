require "csv"
require "json"

catalog_path = File.expand_path("../../data/vehicles.json", __dir__)
source_path = File.join(__dir__, "user-compiled-vehicles.csv")
catalog = JSON.parse(File.read(catalog_path))
rows = CSV.read(source_path, headers: true)
raise "Expected 43 source rows" unless rows.length == 43

source = "User-compiled vehicle dataset; source citations were not supplied."
specification = lambda do |value, unit, notes = nil|
  {
    "value" => value,
    "unit" => unit,
    "provenanceStatus" => value.nil? ? "unknown" : "user-provided",
    "sourceUrl" => nil,
    "sourceDescription" => value.nil? ? "Not supplied in the user-compiled dataset." : source,
    "retrievedAt" => nil,
    "notes" => value.nil? ? nil : (notes || "Unverified user-compiled value; verify for the exact vehicle before use.")
  }
end
planning = lambda do |value, unit|
  specification.call(value, unit, "Unverified planning heuristic only; not a verified range, suitability rating, or fitment approval.")
end
units = {
  "vehicleType" => "text", "bodyStyle" => "text", "drivetrain" => "text", "wheelbaseIn" => "in",
  "lengthIn" => "in", "widthIn" => "in", "heightIn" => "in", "curbWeightLbs" => "lb",
  "gvwrLbs" => "lb", "frontAxleRatingLbs" => "lb", "rearAxleRatingLbs" => "lb",
  "seatingCapacity" => "seats", "doorCount" => "doors", "cargoVolumeFt3" => "ft3",
  "horsepower" => "hp", "torqueLbFt" => "lb-ft", "fuelTankGallons" => "gal",
  "recommendedBatteryKWh" => "kWh", "recommendedMotorKW" => "kW", "estimatedRangeMiles" => "mi",
  "confidenceScore" => "score", "motorLocation" => "text", "batteryLocation" => "text",
  "electronicsLocation" => "text", "thermalSystemLocation" => "text"
}
numeric_fields = {
  "wheelbaseIn" => "Wheelbase", "lengthIn" => "Length", "widthIn" => "Width", "heightIn" => "Height",
  "curbWeightLbs" => "Curb Weight", "gvwrLbs" => "GVWR", "payloadCapacityLbs" => "Payload Capacity",
  "towRatingLbs" => "Tow Rating", "fuelTankGallons" => "Fuel Tank Size"
}
text_fields = { "drivetrain" => "Drivetrain", "engineType" => "Engine Type", "transmissionType" => "Transmission Type", "fuelTankLocation" => "Fuel Tank Location" }
hint_fields = {
  "batteryPackagingScore" => "Battery Packaging Score", "motorPackagingScore" => "Motor Packaging Score",
  "conversionDifficulty" => "Conversion Difficulty", "recommendedBattery" => "Recommended Battery",
  "recommendedMotor" => "Recommended Motor", "estimatedRange" => "Estimated Range", "suitabilityScore" => "Suitability Score"
}

rows.each do |row|
  raise "Malformed source row" unless row.fields.length == rows.headers.length
  make, model = row["Make/Model"].sub(" (benchmark reference)", "").split(" ", 2)
  trim = row["Trim"]
  year = Integer(row["Year"])
  id = [make, model, year, trim].join("-").downcase.gsub(/[^a-z0-9]+/, "-").gsub(/\A-|-\z/, "")
  next if catalog.any? { |vehicle| vehicle["id"] == id }
  if catalog.any? { |vehicle| [vehicle["make"], vehicle["model"], vehicle["year"], vehicle["trim"]] == [make, model, year, trim] }
    trim = "#{trim} (user-compiled #{row['Drivetrain']} configuration)"
  end
  specifications = units.to_h { |key, unit| [key, specification.call(nil, unit)] }
  numeric_fields.each do |key, column|
    value = Float(row[column])
    value = value.to_i if value == value.to_i
    specifications[key] = specification.call(value, units[key] || "lb")
  end
  text_fields.each { |key, column| specifications[key] = specification.call(row[column], "text") }
  [["horsepower", "OEM Horsepower", "hp"], ["torqueLbFt", "OEM Torque", "lb-ft"]].each do |key, column, unit|
    specifications[key] = specification.call(Integer(row[column].split.first), unit, "Unverified user-compiled rating: #{row[column]}.")
  end
  benchmark = row["Make/Model"].include?("benchmark reference")
  if benchmark
    specifications["vehicleType"] = specification.call("OEM EV benchmark reference", "text", "OEM EV benchmark reference, not an ICE conversion donor.")
    specifications["fuelTankLocation"]["notes"] = "User-compiled description of the OEM EV underfloor skateboard; not a fuel tank."
  end
  hints = hint_fields.to_h do |key, column|
    value = %w[batteryPackagingScore motorPackagingScore suitabilityScore].include?(key) ? Integer(row[column]) : row[column]
    value = "#{value} miles" if key == "estimatedRange"
    [key, planning.call(value, "text")]
  end
  catalog << {
    "id" => id, "legacyApiId" => nil, "aliases" => [], "make" => make, "model" => model, "year" => year, "trim" => trim,
    "identityProvenance" => { "provenanceStatus" => "user-provided", "sourceUrl" => nil, "sourceDescription" => source, "retrievedAt" => nil, "notes" => benchmark ? "OEM EV benchmark reference, not an ICE conversion donor." : "Unverified user-compiled make, model, year and trim." },
    "specifications" => specifications, "plannerHints" => hints,
    "migrationNotes" => ["User-compiled dataset; unverified and not independently sourced."]
  }
end

catalog.each do |vehicle|
  next unless vehicle.dig("identityProvenance", "sourceDescription") == source
  %w[curbWeightLbs gvwrLbs horsepower torqueLbFt].each do |key|
    value = vehicle.dig("specifications", key, "value")
    vehicle["specifications"][key]["value"] = value.to_i if value.is_a?(Numeric) && value == value.to_i
  end
end
File.write(catalog_path, JSON.pretty_generate(catalog) + "\n")
puts "Merged #{rows.length} source rows; catalog contains #{catalog.length} variants."