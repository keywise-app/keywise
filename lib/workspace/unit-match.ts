type Unit = { id: string; address?: string | null; unit_number?: string | null };
const label = (value: string) => value.trim().replace(/^(?:unit|apt\.?|apartment|suite|ste\.?)\s+|^#\s*/i, '').toLowerCase();
function identity(address: string, unit: string) {
  const embedded = [...address.matchAll(/(?:\b(?:unit|apt\.?|apartment|suite|ste\.?)\s+|#\s*)([a-z0-9]+(?:-[a-z0-9]+)?)\b/gi)].map(m => label(m[1]));
  const explicit = label(unit);
  const labels = new Set([...embedded, ...(explicit ? [explicit] : [])]);
  if (labels.size > 1) return null;
  const building = address.replace(/(?:\b(?:unit|apt\.?|apartment|suite|ste\.?)\s+|#\s*)([a-z0-9]+(?:-[a-z0-9]+)?)\b/gi, ' ').toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  return building ? { building, unit: [...labels][0] || '' } : null;
}
// Call only with the authenticated owner's choices. Never guess across addresses
// or multiple candidates, or silently resolve conflicting unit identifiers.
export function uniqueUnitMatch<T extends Unit>(choices: T[], address: string, unit = ''): T | undefined {
  const requested = identity(address, unit);
  if (!requested) return;
  const matches = choices.filter(choice => {
    const candidate = identity(choice.address || '', choice.unit_number || '');
    return candidate && requested.building === candidate.building && requested.unit === candidate.unit;
  });
  return matches.length === 1 ? matches[0] : undefined;
}
