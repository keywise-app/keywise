// Narrow corrections to known legacy CMS text on two published guides.
// Once the CMS rows are corrected, these predicates no longer match.
const noticeRules = 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=827.';
const rentCaps = 'https://oag.ca.gov/rentcaps';
const tenantProtection = 'https://oag.ca.gov/tenants';
const deposits = 'https://dre.ca.gov/Publications/ResourceGuidebook/gb10_movingout.html';
const payOrQuit = 'https://selfhelp.courts.ca.gov/eviction-landlord/notice-types';

function communicationGuide(original: string): string {
  const line = original.replace(/\*\*/g, '');
  if (line.includes("when you send a notice, it generates the correct statutory language automatically")) {
    return "Keywise helps organize lease records and communications. Review any notice template for the property, situation, and local rules before serving it; an app does not establish legal compliance.";
  }
  if (line.includes("rent increase notice needs to cite the statute by name")) {
    return original.replace(/or that your AB 1482 rent increase notice needs to cite the statute by name or it.s legally defective\./, "or check the applicable rent cap, timing, and service rules for your property.");
  }
  if (line.includes("pay-or-quit notices must state the exact amount of rent owed")) {
    return `- A [three-day notice to pay rent or quit](${payOrQuit}) must state the exact rent owed, not late fees or other charges. Under Code of Civil Procedure § 1161(2), Saturdays, Sundays, and court holidays do not count toward the three days.`;
  }
  if (line.includes("rent increase notices (for covered units) must give 90 days")) {
    return `- [Civil Code § 1947.12](${rentCaps}) limits most covered units to the lower of 5% plus the applicable change in cost of living or 10% over 12 months; a lower local cap may apply. The [notice rules in § 827](${noticeRules}) are separate. Giving 90 days’ notice does not authorize an increase above an applicable cap.`;
  }
  if (line.includes("Here's one that catches California landlords off guard") && line.includes("90 days for increases over 10%")) {
    return `For a covered unit, first verify the [applicable state and local rent caps](${rentCaps}). Then verify the separate [notice and service rules in Civil Code § 827](${noticeRules}). More notice does not make an above-cap increase lawful.`;
  }
    if (line.includes("5% + local CPI") && line.includes("handles this")) {
    return `1. Check the [Attorney General's published limits](${rentCaps}) and any stricter local rule for the proposed effective date.`;
  }
  if (line.includes("Pricing:") && /Free for 1[–-]2 units/.test(line)) {
    return "**Pricing:** Keywise Free covers one unit. See [current pricing](/pricing) for Pro.";
  }
  if (line.includes("If you manage 1") && line.includes("is free for that")) {
    return "[Keywise](/) is free for one unit. See [current pricing](/pricing) if you manage more.";
  }
  if (/Free tier \(1[–-]2 units\)/.test(line)) {
    return original.replace(/Free tier \(1[–-]2 units\)/, "Free tier available").replace(/(Free tier available\s*(?:\*\*)?\s*\|\s*)✅ Yes/, "$1✅ One unit");
  }
  if (line.includes("§1161 3-day notice language") || line.includes("§ 1161 3-day notice language")) {
    return original.replace(/CC\s*§\s*1161/, "CCP § 1161").replace("✅ Auto-generated", "Review before use");
  }
  if (line.includes("verify current rent cap numbers") || line.includes("Verify current rent cap numbers")) {
    return `Last reviewed December 2026. Check the [Attorney General's current rent caps](${rentCaps}) and any stricter local rules before serving an increase notice.`;
  }
  return original.replace(/\bCC\s*§\s*1161\b/g, "CCP § 1161");
}

function leaseGuide(original: string): string {
  const line = original.replace(/\*\*/g, '');
  if (line.includes("tenants who have lived in the unit for 12 months or more gain just-cause eviction protections")) {
    return `- [Civil Code § 1946.2](${tenantProtection}), not the rent-cap statute, sets state just-cause rules for covered tenancies. They generally apply after 12 months of continuous lawful occupancy, with special timing rules if additional adults join the tenancy. Check coverage before relying on the end of a fixed term.`;
  }
  if (line.includes("property is not exempt from AB 1482") && line.includes("rent increases are limited")) {
    return `For covered tenancies, use the applicable statutory disclosure under [Civil Code § 1946.2](${tenantProtection}). The separate [rent cap in § 1947.12](${rentCaps}) is the lower of 5% plus the applicable change in cost of living or 10% over 12 months. Local law may impose a lower cap.`;
  }
  if (line.includes("building built after January 1, 2005")) {
    return "The state new-construction exemption uses a rolling 15-year period measured from when the unit was issued a certificate of occupancy, not a fixed construction year. Check the applicable local rules separately.";
  }
  if (line.includes("The exemption notice required by Civil Code")) {
    return `For a separately alienable home or condo, exemption under §§ 1947.12(d)(5) and 1946.2(e)(8) generally requires qualifying ownership (not a REIT, corporation, LLC with a corporate member, or mobilehome park management) and delivery of the [applicable statutory written notice](${tenantProtection}). For qualifying tenancies commenced or renewed on or after July 1, 2020, provide it in the rental agreement. Do not use that ownership-based notice as a blanket requirement for other exemptions.`;
  }
  if (line.trimStart().startsWith(">") && line.includes("This property is not subject to the rent limits imposed by Section 1947.12")) {
    return "";
  }
  if (line.includes("that exemption must also be disclosed in writing") && line.includes("same notice")) {
    return `Check the specific exception and notice requirements in [§ 1946.2](${tenantProtection}); do not assume the same notice applies to every exemption.`;
  }
  if (line.includes("tenants can sue for 2x the withheld amount")) {
    return `- Under [Civil Code § 1950.5](${deposits}), bad-faith retention can lead to statutory damages of up to twice the security deposit, in addition to actual damages. This is not automatic.`;
  }
  return original;
}

export function correctLegacyGuide(slug: string, markdown: string): string {
  const correct = slug === "landlord-tenant-communication-app" ? communicationGuide
    : slug === "landlord-lease-agreement-template" ? leaseGuide : null;
  return correct ? markdown.replace(/[^\r\n]+/g, correct) : markdown;
}
