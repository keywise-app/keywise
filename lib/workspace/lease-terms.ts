export function lateFeeLabel(lease: {late_fee_percent?: unknown; late_fee_days?: unknown; late_fee_type?: unknown}) {
  if (lease.late_fee_percent == null || lease.late_fee_percent === '') return 'Not reviewed';
  const amount = Number(lease.late_fee_percent), days = Number(lease.late_fee_days);
  if (!Number.isFinite(amount) || amount < 0) return 'Not reviewed';
  if (amount === 0) return 'None recorded';
  if (lease.late_fee_days == null || lease.late_fee_days === '' || !Number.isInteger(days) || days < 0 || !['fixed','percent'].includes(String(lease.late_fee_type))) return 'Not reviewed';
  return `${lease.late_fee_type === 'fixed' ? '$' + amount : amount + '%'} after ${days} days`;
}
