export const DEFAULT_PERFORMANCE_ASSUMPTIONS = Object.freeze({
  finalDriveRatio: 9,
  tireRadiusMm: 330,
  drivetrainEfficiency: 0.9,
  dragCoefficient: 0.34,
  frontalAreaM2: 2.8,
  rollingResistance: 0.012,
  continuousTorqueFraction: 0.65,
  regenEfficiency: 0.55,
  accessoryKw: 1,
  gradePercent: 0,
  ambientC: 20,
  payloadLb: 0,
  driveCyclePercent: 100,
});

const MPH_PER_MPS = 2.2369362920544;
const METERS_PER_MILE = 1609.344;
const LB_TO_KG = 0.45359237;
const GRAVITY = 9.80665;
const AIR_DENSITY = 1.225;
const number = (value) => value === "" || value == null ? null : Number.isFinite(Number(value)) ? Number(value) : null;

export function simulatePerformance({ vehicle, battery, motor, weightBalanceEstimate, rangeInputs = null, assumptions: supplied = {} }) {
  const assumptions = { ...DEFAULT_PERFORMANCE_ASSUMPTIONS, ...supplied };
  const warnings = [
    "Planning projection only; not a validated track, range, or safety claim.",
    "Final drive ratio, tire radius, drivetrain efficiency, drag, frontal area, rolling resistance, regenerative braking, and accessory loads are unverified assumptions.",
    "No tire traction, motor speed limit, shifting, thermal derating, battery capacity, or state-of-charge limits are modeled.",
  ];
  const errors = [];
  for (const [field, minimum, maximum] of [
    ["finalDriveRatio", 0.1, 30], ["tireRadiusMm", 100, 1000], ["drivetrainEfficiency", 0.1, 1],
    ["dragCoefficient", 0.05, 2], ["frontalAreaM2", 0.5, 10], ["rollingResistance", 0, 0.1],
    ["continuousTorqueFraction", 0.01, 1], ["regenEfficiency", 0, 1], ["accessoryKw", 0, 20],
    ["gradePercent", -20, 20], ["ambientC", -30, 50], ["payloadLb", 0, 3000], ["driveCyclePercent", 50, 150],
  ]) {
    const value = number(assumptions[field]);
    if (value === null || value < minimum || value > maximum) errors.push(`${field} must be between ${minimum} and ${maximum}.`);
    else assumptions[field] = value;
  }
  const torqueNm = number(motor?.torque);
  const motorPowerKw = number(motor?.power);
  const weightLb = weightBalanceEstimate?.status === "calculated"
    ? number(weightBalanceEstimate.estimatedVehicleWeightLb) : number(vehicle?.curbWeightLbs);
  if (!vehicle) errors.push("Select a vehicle.");
  if (!battery) errors.push("Select a battery.");
  if (!motor || !torqueNm || torqueNm <= 0 || !motorPowerKw || motorPowerKw <= 0) errors.push("A motor with positive peak torque and power is required.");
  if (!weightLb || weightLb <= 0) errors.push("Enter a complete weight-balance estimate or select a vehicle with curb weight.");
  if (weightBalanceEstimate?.status !== "calculated") warnings.push("Converted vehicle mass unavailable; catalog curb weight is used without conversion mass changes.");
  else warnings.push("Converted mass uses the user-entered weight-balance estimate and is not independently verified.");
  if (!number(battery?.voltageV)) warnings.push("Battery system voltage is unknown; electrical compatibility is not assessed.");
  else warnings.push("Battery system voltage is catalog/user-provided and electrical compatibility is not assessed.");
  const batteryLimit = number(battery?.maxDischargePowerKw);
  if (!(batteryLimit > 0)) warnings.push("Battery discharge power is unknown; motor power is not battery-limited.");
  else warnings.push("Battery discharge power is catalog/user-provided and unverified; it limits motor power after drivetrain efficiency.");
  warnings.push("Motor peak torque and power are catalog/user-provided and unverified; continuous torque is an assumed fraction of peak.");
  if (errors.length) return { status: "incomplete", errors, warnings };

  const massKg = (weightLb + assumptions.payloadLb) * LB_TO_KG;
  const radiusM = assumptions.tireRadiusMm / 1000;
  const ratioEfficiency = assumptions.finalDriveRatio * assumptions.drivetrainEfficiency;
  const peakWheelTorque = torqueNm * ratioEfficiency;
  const continuousWheelTorque = peakWheelTorque * assumptions.continuousTorqueFraction;
  const maxWheelPowerW = Math.min(motorPowerKw, batteryLimit > 0 ? batteryLimit : Infinity) * 1000 * assumptions.drivetrainEfficiency;
  const wheelTorque = (speed, continuous = false) => Math.min(continuous ? continuousWheelTorque : peakWheelTorque, speed > 0 ? maxWheelPowerW * radiusM / speed : Infinity);
  const tractiveForce = (speed, continuous = false) => wheelTorque(speed, continuous) / radiusM;
  const angle = Math.atan(assumptions.gradePercent / 100);
  const resistance = (speed, slope = angle) => massKg * GRAVITY * (assumptions.rollingResistance * Math.cos(slope) + Math.sin(slope)) + 0.5 * AIR_DENSITY * assumptions.dragCoefficient * assumptions.frontalAreaM2 * speed * speed;
  const curve = Array.from({ length: 31 }, (_, index) => {
    const speedMph = index * 5;
    const speed = speedMph / MPH_PER_MPS;
    return { speedMph, peakWheelTorqueNm: wheelTorque(speed), continuousWheelTorqueNm: wheelTorque(speed, true), tractiveForceN: tractiveForce(speed) };
  });
  const acceleration = [{ seconds: 0, speedMph: 0 }];
  let speed = 0;
  let distance = 0;
  let time = 0;
  let zeroToSixtySeconds = null;
  let quarterMile = null;
  const step = 0.05;
  for (let index = 0; index < 3600 && (!quarterMile || zeroToSixtySeconds === null); index += 1) {
    const force = tractiveForce(speed) - resistance(speed);
    const nextSpeed = Math.max(0, speed + force / massKg * step);
    const nextDistance = distance + (speed + nextSpeed) / 2 * step;
    if (zeroToSixtySeconds === null && nextSpeed >= 60 / MPH_PER_MPS) zeroToSixtySeconds = time + step * ((60 / MPH_PER_MPS - speed) / (nextSpeed - speed));
    if (!quarterMile && nextDistance >= 402.336) {
      const fraction = (402.336 - distance) / (nextDistance - distance);
      quarterMile = { seconds: time + step * fraction, trapSpeedMph: (speed + (nextSpeed - speed) * fraction) * MPH_PER_MPS };
    }
    time += step;
    speed = nextSpeed;
    distance = nextDistance;
    if (index % 10 === 9) acceleration.push({ seconds: time, speedMph: speed * MPH_PER_MPS });
    if (speed < 0.001 && force <= 0) break;
  }
  const solveGradePercent = (forceN) => {
    if (forceN >= massKg * GRAVITY) return null;
    let low = 0;
    let high = Math.PI / 2;
    for (let index = 0; index < 50; index += 1) {
      const middle = (low + high) / 2;
      if (massKg * GRAVITY * (Math.sin(middle) + assumptions.rollingResistance * Math.cos(middle)) <= forceN) low = middle;
      else high = middle;
    }
    return Math.tan(low) * 100;
  };
  const gradeabilityPercent = solveGradePercent(tractiveForce(0, true));
  const peakGradeabilityPercent = solveGradePercent(tractiveForce(0, false));
  const accessoryKw = assumptions.accessoryKw + Math.abs(assumptions.ambientC - 20) * 0.08;
  const cycleEnergy = (speedsMph) => {
    let energyJ = 0;
    let distanceM = 0;
    let feasible = true;
    for (let index = 1; index < speedsMph.length; index += 1) {
      const previous = speedsMph[index - 1] / MPH_PER_MPS;
      const current = speedsMph[index] / MPH_PER_MPS;
      const average = (previous + current) / 2;
      const requiredForce = massKg * (current - previous) + resistance(average);
      if (requiredForce > tractiveForce(average)) feasible = false;
      const tractionPower = requiredForce * average;
      energyJ += (tractionPower >= 0 ? tractionPower / assumptions.drivetrainEfficiency : tractionPower * assumptions.regenEfficiency) + accessoryKw * 1000;
      distanceM += average;
    }
    return { whPerMile: distanceM > 0 && feasible ? Math.max(0, energyJ) / 3600 / (distanceM / METERS_PER_MILE) : null, feasible };
  };
  const scale = assumptions.driveCyclePercent / 100;
  const city = Array.from({ length: 121 }, (_, index) => {
    const phase = index % 40;
    return (phase < 10 ? phase * 3 : phase < 20 ? 30 : phase < 30 ? (30 - (phase - 20) * 3) : 0) * scale;
  });
  const highway = Array.from({ length: 121 }, () => 65 * scale);
  const cityResult = cycleEnergy(city);
  const highwayResult = cycleEnergy(highway);
  if (!cityResult.feasible || !highwayResult.feasible) warnings.push("One or more drive cycles require more tractive force than available; their energy projection is unavailable.");

  let calibratedCity = cityResult.whPerMile;
  let calibratedHighway = highwayResult.whPerMile;
  const targetBasisKWhPerMile = number(rangeInputs?.energyConsumptionKWhPerMile);
  if (targetBasisKWhPerMile > 0 && Number.isFinite(calibratedCity) && Number.isFinite(calibratedHighway)) {
    const targetCombinedWhPerMile = targetBasisKWhPerMile * 1000;
    const rawCombinedWhPerMile = 0.55 * calibratedCity + 0.45 * calibratedHighway;
    if (rawCombinedWhPerMile > 0) {
      const scaleFactor = targetCombinedWhPerMile / rawCombinedWhPerMile;
      calibratedCity = calibratedCity * scaleFactor * 0.92;
      calibratedHighway = calibratedHighway * scaleFactor * 1.09;
      warnings.push(`City/highway cycle consumption is calibrated to the configured ${Math.round(targetCombinedWhPerMile)} Wh/mi (${targetBasisKWhPerMile} kWh/mi) range consumption basis.`);
    }
  }
  return { status: "calculated", assumptions, warnings, massKg, curve, acceleration, zeroToSixtySeconds, quarterMile, gradeabilityPercent, peakGradeabilityPercent, energyWhPerMile: { city: calibratedCity, highway: calibratedHighway } };
}