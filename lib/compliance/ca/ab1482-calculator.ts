// AB 1482 statewide estimates for verified periods only.
import type { RentCapResult, DoubleIncreaseWarning } from '../types';
import {
  AB1482_NEW_CONSTRUCTION_EXEMPTION_YEARS,
  CAP_REGION_LABELS,
  VERIFIED_CAP_PERIODS,
} from './ab1482-config';
import { lookupZip } from './zip-to-region';

export interface AB1482Input {
  zipCode: string;
  yearBuilt: number;
  propertyType: 'single-family' | 'duplex' | 'duplex-owner-occupied' | 'multifamily' | 'condo' | 'mobile-home';
  ownerType: 'individual' | 'llc-no-corp' | 'corporation';
  exemptionNoticeGiven?: boolean;
  currentRent: number;
  effectiveDate: string; // ISO date of proposed increase
  lastIncreaseDate?: string | null;
  lastIncreaseAmount?: number | null;
}

export function calculateAB1482(input: AB1482Input): RentCapResult {
  const {
    zipCode, yearBuilt, propertyType, ownerType, exemptionNoticeGiven,
    currentRent, effectiveDate, lastIncreaseDate, lastIncreaseAmount,
  } = input;

  const unavailable = (reason: string): RentCapResult => ({
    eligible: true,
    localOverrides: false,
    unavailableReason: reason,
    plainEnglish: reason,
  });

  const effectiveDateObj = new Date(effectiveDate);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) ||
      !Number.isFinite(effectiveDateObj.valueOf()) ||
      effectiveDateObj.toISOString().slice(0, 10) !== effectiveDate) {
    return unavailable('Enter a valid effective date to look up the statewide cap.');
  }
  const effectiveYear = effectiveDateObj.getUTCFullYear();
  const zipResult = lookupZip(zipCode);

  // --- STEP 2: Exemption checks ---

  // 2a: New construction (15-year rolling)
  const exemptionCutoff = effectiveYear - AB1482_NEW_CONSTRUCTION_EXEMPTION_YEARS;
  if (yearBuilt === exemptionCutoff) {
    return unavailable('The year alone cannot determine the 15-year exemption. Confirm the certificate of occupancy date and local rules.');
  }
  if (yearBuilt > exemptionCutoff) {
    return {
      eligible: false,
      exemptionReason: `Your property was entered as built in ${yearBuilt}. It may qualify for the 15-year new construction exemption. Verify the certificate of occupancy date before relying on this result.`,
      localOrdinance: zipResult.localOrdinance,
      localOverrides: false,
      plainEnglish: `The exemption uses the actual certificate of occupancy date, not an approximation from the building year. Local rent rules may still apply.`,
    };
  }

  // 2b: Single-family / condo exemption
  if (
    (propertyType === 'single-family' || propertyType === 'condo') &&
    ownerType !== 'corporation' &&
    exemptionNoticeGiven === true
  ) {
    return {
      eligible: false,
      exemptionReason: `Single-family homes and condos owned by individuals (not corporations/REITs) are exempt from AB 1482 when proper written notice has been given under Civil Code § 1947.12.`,
      localOrdinance: zipResult.localOrdinance,
      localOverrides: false,
      plainEnglish: `Your property qualifies for the single-family/condo exemption because you are not a corporation and you have provided the required exemption notice to your tenant.`,
    };
  }

  // 2c: Owner-occupied duplex
  if (propertyType === 'duplex-owner-occupied' && ownerType !== 'corporation') {
    return {
      eligible: false,
      exemptionReason: `Owner-occupied duplexes are exempt from AB 1482 when the owner is not a corporation, REIT, or LLC with a corporate member, and occupies one unit as their principal residence.`,
      localOrdinance: zipResult.localOrdinance,
      localOverrides: false,
      plainEnglish: `Your duplex is exempt because you live in one unit and are not a corporate owner.`,
    };
  }

  // 2d: SFH/condo owned by corporation — NOT exempt
  // (falls through to calculation)

  // 2e: SFH/condo individual but no exemption notice — NOT exempt
  // AB 1482 applies because the notice wasn't given

  if (zipResult.county === 'Unknown' || zipResult.regionUncertain) {
    return unavailable('This ZIP does not establish a California rent-cap region. Verify the property county and local rules before relying on a rate.');
  }
  const period = VERIFIED_CAP_PERIODS.find(({ from, through }) => effectiveDate >= from && effectiveDate <= through);
  if (!period) {
    return unavailable('A statewide cap has not been verified in this calculator for the selected effective date.');
  }
  if (zipResult.localOrdinance) {
    return unavailable(`Local rent rules may apply in ${zipResult.localOrdinance.city}. This tool has not verified the local cap or the property’s coverage, so it cannot show a maximum for this address.`);
  }
  if (!Number.isFinite(currentRent) || currentRent <= 0) {
    return unavailable('Enter a positive current monthly rent to estimate the increase.');
  }

  const regionLabel = CAP_REGION_LABELS[zipResult.region];
  const applicableCap = period.rates[zipResult.region];
  let baseRent = currentRent;
  let doubleIncreaseWarning: DoubleIncreaseWarning | undefined;
  let maxIncreaseDollars: number;

  // Floor the increase to a cent; rounding up can exceed the cap.
  const capInDollars = (rent: number) => Math.floor(Math.round(rent * 100) * Math.round(applicableCap * 10) / 1000) / 100;
  const prior = lastIncreaseAmount ?? 0;
  if (lastIncreaseDate && prior > 0 && prior < currentRent) {
    const lastDate = new Date(lastIncreaseDate);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lastIncreaseDate) || !Number.isFinite(lastDate.valueOf()) || lastDate.toISOString().slice(0, 10) !== lastIncreaseDate || lastIncreaseDate > effectiveDate) {
      return unavailable('Enter a valid prior increase date on or before the selected effective date.');
    }
    const priorAnniversary = new Date(lastDate);
    priorAnniversary.setUTCFullYear(priorAnniversary.getUTCFullYear() + 1);
    if (effectiveDateObj < priorAnniversary) {
      baseRent = currentRent - prior;
      const remainingDollars = Math.max(0, Math.round((capInDollars(baseRent) - prior) * 100) / 100);
      doubleIncreaseWarning = {
        priorAmount: prior,
        priorDate: lastIncreaseDate,
        combinedCapPercent: applicableCap,
        remainingDollars,
        remainingPercent: Math.round((remainingDollars / baseRent) * 1000) / 10,
      };
    }
  } else if (lastIncreaseDate || prior !== 0) {
    return unavailable('To account for an earlier increase, enter a valid date and amount below the current rent.');
  }
  maxIncreaseDollars = doubleIncreaseWarning?.remainingDollars ?? capInDollars(baseRent);
  const maxNewRent = Math.round((currentRent + maxIncreaseDollars) * 100) / 100;
  const noticeRequired = 30;
  const earliest = new Date();
  earliest.setDate(earliest.getDate() + noticeRequired);
  const earliestEffectiveDate = earliest.toISOString().slice(0, 10);

  return {
    eligible: true,
    localOverrides: false,
    cpiRegion: regionLabel,
    applicableCap,
    maxNewRent,
    maxIncreaseDollars,
    formulaBreakdown: `Published statewide cap: ${applicableCap}% (effective ${period.from} through ${period.through})`,
    noticeRequired,
    earliestEffectiveDate,
    doubleIncreaseWarning,
    plainEnglish: `For ${regionLabel}, the Attorney General publishes a ${applicableCap}% statewide cap for this effective date. Based on the rent history entered here, the estimated remaining increase under that state cap is $${maxIncreaseDollars.toLocaleString()} per month. This is not a determination of the lawful rent: confirm the county, any stricter local rules, the unit’s coverage, and the lowest rent and all increases in the preceding 12 months before acting. Notice and service requirements are separate.`,
  };
}
