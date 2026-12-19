/**
 * Chart parameters for the SMB design system.
 *
 * The categorical trio (blue / pink / green) was checked with the data-viz
 * validator: lightness band, chroma floor, CVD separation and contrast all pass
 * on an all-pairs basis against a white surface. Changing a hue means re-running
 * that validation.
 */

export const SERIES = ['#1b69b5', '#e75b7e', '#15803d'] as const;

/** Sequential ramp for ordered data (pipeline progression, forecast confidence). */
export const SEQ = ['#9dbcdd', '#79a4cf', '#548cc1', '#2f74b2', '#1b69b5', '#124c84'] as const;

export const STATUS = {
  good: '#15803d',
  warn: '#b4760e',
  serious: '#c2410c',
  critical: '#b9444f',
} as const;

export const AXIS = '#8295a8';
export const GRID = '#e9eef4';

/** Channel identity stays fixed wherever a channel appears. */
export const CHANNEL_COLOUR: Record<string, string> = {
  whatsapp: SERIES[0],
  email: SERIES[1],
  webform: SERIES[2],
  portal: '#548cc1',
  phone: '#79a4cf',
  exhibition: '#9dbcdd',
  referral: '#2f74b2',
};

export const FORECAST_COLOUR: Record<string, string> = {
  commit: SEQ[5],
  best_case: SEQ[3],
  pipeline: SEQ[1],
};

export const BAND_STYLE: Record<string, { label: string; fg: string; bg: string }> = {
  strong: { label: 'Strong', fg: 'text-good-600', bg: 'bg-good-50' },
  promising: { label: 'Promising', fg: 'text-brand-600', bg: 'bg-brand-50' },
  fragile: { label: 'Fragile', fg: 'text-warn-600', bg: 'bg-warn-50' },
  at_risk: { label: 'At risk', fg: 'text-crit-600', bg: 'bg-crit-50' },
};
