export function billingReturnOrigin(): string {
  if (process.env.VERCEL_ENV === 'preview') {
    const host = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
    if (!host || !/^[a-z0-9-]+\.vercel\.app$/i.test(host)) {
      throw new Error('Preview billing return URL is unavailable');
    }
    return `https://${host}`;
  }
  return 'https://keywise.app';
}
