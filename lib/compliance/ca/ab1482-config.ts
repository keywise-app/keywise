// lib/compliance/ca/ab1482-config.ts
//
// AB 1482 (Tenant Protection Act) configuration.
// Verify both rates and date ranges against the Attorney General's published chart before extending coverage.

export const AB1482_FIXED_COMPONENT = 5.0;
export const AB1482_HARD_CAP = 10.0;
export const AB1482_MAX_INCREASES_PER_YEAR = 2;
export const AB1482_NEW_CONSTRUCTION_EXEMPTION_YEARS = 15;
export const AB1482_SUNSET_DATE = '2030-01-01'; // May have been extended to 2035 — verify

export type CpiRegionId =
  | 'los-angeles'
  | 'san-francisco'
  | 'riverside'
  | 'san-diego'
  | 'west-region';

export const AB1482_RATE_SOURCE = 'https://oag.ca.gov/rentcaps';

interface VerifiedCapPeriod {
  from: string; // inclusive YYYY-MM-DD
  through: string; // inclusive YYYY-MM-DD
  rates: Record<CpiRegionId, number>;
}

// California Attorney General statewide rent-increase chart, verified December 10, 2026.
// Enter the published cap directly: the statewide CPI (not the West Region index)
// applies in all other counties, and the relevant BLS month is not always April.
export const VERIFIED_CAP_PERIODS: VerifiedCapPeriod[] = [
  {
    from: '2025-08-01', through: '2026-07-31',
    rates: { 'los-angeles': 8, 'riverside': 7.5, 'san-diego': 8.8, 'san-francisco': 6.3, 'west-region': 7.7 },
  },
  {
    from: '2026-08-01', through: '2027-07-31',
    rates: { 'los-angeles': 8.7, 'riverside': 8.1, 'san-diego': 8.2, 'san-francisco': 8.8, 'west-region': 8.6 },
  },
];

export const CAP_REGION_LABELS: Record<CpiRegionId, string> = {
  'los-angeles': 'Los Angeles and Orange counties',
  'riverside': 'Riverside and San Bernardino counties',
  'san-diego': 'San Diego County',
  'san-francisco': 'San Francisco area',
  'west-region': 'All other California counties',
};

// Local rent control ordinances that may override AB 1482 (stricter = lower cap)
// These cities have their own rent stabilization; AB 1482 still applies as a ceiling
// but if the local rate is lower, the local rate controls.
export interface LocalOrdinanceConfig {
  rate: number;
  note: string;
  effectivePeriod?: string;
}

// These rates are point-in-time snapshots of ordinances that reset annually
// (usually each summer). Never show one as current fact without this caveat —
// several were already past their own effectivePeriod window as of the last
// time this file was reviewed (Aug 2026), and there's no live feed keeping
// them current.
export const ORDINANCE_FRESHNESS_WARNING =
  "Local rent-control rates reset annually (usually each summer) and this figure may be from a prior cycle. Confirm the current rate directly with the city's rent board before relying on it.";

export const LOCAL_ORDINANCES: Record<string, LocalOrdinanceConfig> = {
  'Los Angeles':    { rate: 3.0, note: 'LA RSO: 3% (+ 1% if landlord pays gas/electric)', effectivePeriod: 'Jul 2025 – Jun 2026' },
  'San Francisco':  { rate: 1.4, note: '60% of SF-Oakland CPI (Oct-Oct)', effectivePeriod: 'Mar 2025 – Feb 2026' },
  'Oakland':        { rate: 0.8, note: '60% of local CPI, capped at 3%', effectivePeriod: 'Aug 2025 – Jul 2026' },
  'Berkeley':       { rate: 1.0, note: '65% of CPI (2026 AGA)', effectivePeriod: 'Jan 2026+' },
  'Santa Monica':   { rate: 2.3, note: 'Rent Control Board rate (max $60/mo)', effectivePeriod: 'Sep 2025 – Aug 2026' },
  'West Hollywood': { rate: 2.25, note: '75% of LA CPI', effectivePeriod: 'Sep 2025 – Aug 2026' },
  'Beverly Hills':  { rate: 3.9, note: 'CPI-based (through Jun 2025 — verify current)', effectivePeriod: 'Through Jun 2025' },
  'San Jose':       { rate: 2.7, note: 'CSFRA rate', effectivePeriod: 'Sep 2025+' },
  'Mountain View':  { rate: 2.7, note: 'CSFRA rate', effectivePeriod: 'Sep 2025+' },
  'Richmond':       { rate: 1.62, note: 'Rent Board AGA', effectivePeriod: '2025' },
  'Alameda':        { rate: 1.0, note: 'AGA cap', effectivePeriod: 'Sep 2025 – Aug 2026' },
  'East Palo Alto': { rate: 0, note: 'Vacancy control — contact city for current rate' },
  'Hayward':        { rate: 5.0, note: 'Up to 5% per ordinance — verify with city' },
  'Santa Ana':      { rate: 0, note: 'Verify the current rate with the city' },
  'Palm Springs':   { rate: 0, note: 'Verify the current rate with the city' },
  'Sacramento':     { rate: 0, note: 'Verify the current rate with the city' },
};

// County → CPI region mapping
export const COUNTY_TO_REGION: Record<string, CpiRegionId> = {
  'Los Angeles': 'los-angeles',
  'Orange': 'los-angeles',
  'San Francisco': 'san-francisco',
  'Alameda': 'san-francisco',
  'Contra Costa': 'san-francisco',
  'Marin': 'san-francisco',
  'San Mateo': 'san-francisco',
  'Riverside': 'riverside',
  'San Bernardino': 'riverside',
  'San Diego': 'san-diego',
  // All others default to 'west-region'
};
