import { roundHalfUp } from "../shared/rounding";
import { SurchargeBracket } from "./types";

export interface SurchargeResult {
  surcharge: number;
  ratePercent: number;
  marginalReliefApplied: number;
}

const DEFAULT_NEW_SURCHARGE: SurchargeBracket[] = [
  { threshold: 5000000, rate: 10 },
  { threshold: 10000000, rate: 15 },
  { threshold: 20000000, rate: 25 },
];

const DEFAULT_OLD_SURCHARGE: SurchargeBracket[] = [
  { threshold: 5000000, rate: 10 },
  { threshold: 10000000, rate: 15 },
  { threshold: 20000000, rate: 25 },
  { threshold: 50000000, rate: 37 },
];

/**
 * Pure statutory surcharge calculator with marginal relief protection.
 */
export function calculateSurcharge(
  taxableIncome: number,
  baseTax: number,
  regime: "new" | "old",
  brackets?: SurchargeBracket[]
): SurchargeResult {
  if (taxableIncome <= 5000000 || baseTax <= 0) {
    return { surcharge: 0, ratePercent: 0, marginalReliefApplied: 0 };
  }

  const list = [...(brackets || (regime === "new" ? DEFAULT_NEW_SURCHARGE : DEFAULT_OLD_SURCHARGE))].sort(
    (a, b) => a.threshold - b.threshold
  );

  let applicableBracket: SurchargeBracket | null = null;
  for (const b of list) {
    if (taxableIncome > b.threshold) {
      applicableBracket = b;
    }
  }

  if (!applicableBracket) {
    return { surcharge: 0, ratePercent: 0, marginalReliefApplied: 0 };
  }

  const rawSurcharge = roundHalfUp((baseTax * applicableBracket.rate) / 100);
  // Marginal relief ensures total surcharge does not exceed income above the threshold
  const excessOverThreshold = taxableIncome - applicableBracket.threshold;
  let surcharge = rawSurcharge;
  let marginalReliefApplied = 0;

  if (rawSurcharge > excessOverThreshold) {
    surcharge = Math.max(0, excessOverThreshold);
    marginalReliefApplied = rawSurcharge - surcharge;
  }

  return {
    surcharge,
    ratePercent: applicableBracket.rate,
    marginalReliefApplied,
  };
}
