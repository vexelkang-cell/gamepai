export function formatSI(value: number, unit: string, decimals = 2): string {
  if (!Number.isFinite(value)) return `— ${unit}`;
  const abs = Math.abs(value);
  if (abs === 0) return `0 ${unit}`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(decimals)} M${unit}`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(decimals)} k${unit}`;
  if (abs >= 1) return `${value.toFixed(decimals)} ${unit}`;
  if (abs >= 1e-3) return `${(value * 1e3).toFixed(decimals)} m${unit}`;
  if (abs >= 1e-6) return `${(value * 1e6).toFixed(decimals)} µ${unit}`;
  if (abs >= 1e-9) return `${(value * 1e9).toFixed(decimals)} n${unit}`;
  return `${(value * 1e12).toFixed(decimals)} p${unit}`;
}

export function formatVoltage(v: number): string {
  return formatSI(v, 'V', Math.abs(v) >= 100 ? 1 : 2);
}

export function formatCurrent(i: number): string {
  if (!Number.isFinite(i)) return '— A';
  const abs = Math.abs(i);
  if (abs < 1e-9) return '0.00 mA';
  if (abs >= 1) return `${i.toFixed(3)} A`;
  if (abs >= 1e-3) return `${(i * 1e3).toFixed(2)} mA`;
  return `${(i * 1e6).toFixed(1)} µA`;
}

export function formatResistance(r: number): string {
  if (!Number.isFinite(r) || r > 1e9) return '∞ Ω';
  if (r < 1e-3) return '0 Ω';
  if (r >= 1e6) return `${(r / 1e6).toFixed(2)} MΩ`;
  if (r >= 1e3) return `${(r / 1e3).toFixed(2)} kΩ`;
  return `${r.toFixed(r < 10 ? 2 : 1)} Ω`;
}

export function formatPower(p: number): string {
  return formatSI(p, 'W', Math.abs(p) >= 10 ? 1 : 2);
}

export function formatCapacitance(c: number): string {
  if (c >= 1) return `${c.toFixed(2)} F`;
  if (c >= 1e-3) return `${(c * 1e3).toFixed(1)} mF`;
  if (c >= 1e-6) return `${(c * 1e6).toFixed(c * 1e6 < 10 ? 1 : 0)} µF`;
  if (c >= 1e-9) return `${(c * 1e9).toFixed(0)} nF`;
  return `${(c * 1e12).toFixed(0)} pF`;
}

export function formatInductance(l: number): string {
  if (l >= 1) return `${l.toFixed(2)} H`;
  if (l >= 1e-3) return `${(l * 1e3).toFixed(1)} mH`;
  return `${(l * 1e6).toFixed(0)} µH`;
}

const DIGIT_COLORS = [
  '#111827', // 0 black
  '#78350f', // 1 brown
  '#dc2626', // 2 red
  '#ea580c', // 3 orange
  '#eab308', // 4 yellow
  '#16a34a', // 5 green
  '#2563eb', // 6 blue
  '#7c3aed', // 7 violet
  '#64748b', // 8 grey
  '#f8fafc', // 9 white
];

const MULT_COLORS: Record<string, string> = {
  '-2': '#94a3b8', // silver
  '-1': '#ca8a04', // gold
};

export function getResistorColorBands(ohms: number): string[] {
  if (!Number.isFinite(ohms) || ohms <= 0) return ['#111827', '#111827', '#111827', '#ca8a04'];
  let exp = Math.floor(Math.log10(ohms)) - 1;
  let sig = Math.round(ohms / Math.pow(10, exp));
  if (sig >= 100) {
    sig = Math.round(sig / 10);
    exp += 1;
  }
  if (sig < 10) sig = 10;
  const d1 = Math.floor(sig / 10) % 10;
  const d2 = sig % 10;
  const multColor =
    exp < 0
      ? MULT_COLORS[String(exp)] ?? '#ca8a04'
      : DIGIT_COLORS[Math.min(9, Math.max(0, exp))] ?? '#111827';
  return [DIGIT_COLORS[d1], DIGIT_COLORS[d2], multColor, '#ca8a04'];
}

export const RESISTOR_PRESETS = [
  1, 10, 100, 220, 330, 470, 1000, 4700, 10000, 100000, 1000000,
];

export const CAPACITOR_PRESETS = [
  10e-12, 100e-12, 1e-9, 10e-9, 100e-9, 1e-6, 10e-6, 100e-6, 1000e-6,
];

export const INDUCTOR_PRESETS = [
  1e-6, 10e-6, 100e-6, 1e-3, 10e-3, 100e-3, 0.5, 1,
];

export const AC_VOLTAGE_PRESETS = [1, 6, 12, 24, 110, 220, 230];
export const AC_FREQ_PRESETS = [50, 60, 100, 400, 1000];
