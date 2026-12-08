export type TorqueSpeedPoint = { speedRadS: number; torqueNm: number };
export type ActuatorDefinition = {
  id: string;
  manufacturer: string;
  model: string;
  continuousTorqueNm: number;
  peakTorqueNm: number;
  stallTorqueNm?: number;
  noLoadSpeedRadS?: number;
  ratedSpeedRadS?: number;
  torqueSpeedCurve?: TorqueSpeedPoint[];
  voltageV?: number;
  continuousCurrentA?: number;
  peakCurrentA?: number;
  thermalDutyCycle?: string;
  sourceReference?: string;
  retrievedAt?: string;
  verifiedData: boolean;
};

export type ActuatorComparison = {
  peakDemandNm: number;
  continuousDemandNm: number;
  maxRequiredSpeedRadS: number;
  marginNm: number;
  continuousMarginRatio: number;
  exceedsContinuousLimit: boolean;
  exceedsPeakLimit: boolean;
  warnings: string[];
};

export function availableTorqueAt(actuator: ActuatorDefinition, speedRadS: number): number | null {
  if (actuator.torqueSpeedCurve?.length) {
    const curve = [...actuator.torqueSpeedCurve].sort((a, b) => a.speedRadS - b.speedRadS);
    if (speedRadS <= curve[0].speedRadS) return curve[0].torqueNm;
    if (speedRadS >= curve[curve.length - 1].speedRadS) return curve[curve.length - 1].torqueNm;
    for (let i = 1; i < curve.length; i++) {
      if (speedRadS <= curve[i].speedRadS) {
        const a = curve[i - 1], b = curve[i];
        const t = (speedRadS - a.speedRadS) / (b.speedRadS - a.speedRadS);
        return a.torqueNm + t * (b.torqueNm - a.torqueNm);
      }
    }
  }
  if (actuator.noLoadSpeedRadS && actuator.stallTorqueNm != null) {
    const ratio = Math.max(0, 1 - speedRadS / actuator.noLoadSpeedRadS);
    return actuator.stallTorqueNm * ratio;
  }
  return null;
}

export function compareActuator(actuator: ActuatorDefinition, torqueNm: number[], speedRadS: number[] = []): ActuatorComparison {
  const peakDemandNm = torqueNm.length ? Math.max(...torqueNm.map(Math.abs)) : 0;
  const continuousDemandNm = torqueNm.length ? Math.sqrt(torqueNm.reduce((s, v) => s + v * v, 0) / torqueNm.length) : 0;
  const maxRequiredSpeedRadS = speedRadS.length ? Math.max(...speedRadS.map(Math.abs)) : 0;
  const marginNm = actuator.continuousTorqueNm - continuousDemandNm;
  const warnings: string[] = [];
  if (!actuator.verifiedData) warnings.push('Actuator specifications are user-defined or not independently verified.');
  if (actuator.stallTorqueNm != null) warnings.push('Stall torque is a limit condition and must not be treated as continuous operating torque.');
  if (actuator.sourceReference == null) warnings.push('No source reference is recorded for this actuator.');
  return {
    peakDemandNm,
    continuousDemandNm,
    maxRequiredSpeedRadS,
    marginNm,
    continuousMarginRatio: actuator.continuousTorqueNm ? marginNm / actuator.continuousTorqueNm : 0,
    exceedsContinuousLimit: continuousDemandNm > actuator.continuousTorqueNm,
    exceedsPeakLimit: peakDemandNm > actuator.peakTorqueNm,
    warnings,
  };
}
