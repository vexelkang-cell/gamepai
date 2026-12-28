import {
  CircuitComponent,
  ComponentRuntime,
  ValidationIssue,
  Wire,
  WireRuntime,
} from './types';
import { AC_SOURCE_TYPES, CAP_TYPES, getCatalogEntry, LAMP_TYPES, SOURCE_TYPES } from './catalog';

export function validateCircuit(
  components: CircuitComponent[],
  wires: Wire[],
  compRuntime: Record<string, ComponentRuntime>,
  wireRuntime: Record<string, WireRuntime>,
  floatingNodes: Set<number>,
  hasLiveSource: boolean,
  solverError?: string
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (solverError) {
    issues.push({
      id: 'solver_err',
      severity: 'error',
      code: 'SOLVER_SINGULAR',
      title: 'Kesalahan Solver',
      message: solverError,
    });
  }

  let hasHighVoltageAC = false;

  for (const c of components) {
    const rt = compRuntime[c.id];
    const entry = getCatalogEntry(c.type);

    if (entry.isHighVoltage || (AC_SOURCE_TYPES.has(c.type) && (c.params.voltage ?? 0) >= 50)) {
      hasHighVoltageAC = true;
    }

    if (!rt) continue;

    // Fuse blown / MCB / RCD tripped
    if (rt.blown && (c.type === 'fuse' || c.type === 'fuse_box')) {
      issues.push({
        id: `blown_${c.id}`,
        severity: 'error',
        code: 'FUSE_BLOWN',
        title: `Sekring ${c.label} Putus`,
        message: `${c.label} putus akibat arus melebihi rating ${c.params.fuseRating ?? 1}A. Reset untuk mengganti.`,
        componentId: c.id,
      });
    } else if (rt.blown && LAMP_TYPES.has(c.type)) {
      issues.push({
        id: `lamp_blown_${c.id}`,
        severity: 'error',
        code: 'OVERVOLTAGE',
        title: `${c.label} Rusak`,
        message: `${c.label} terbakar akibat tegangan berlebih melewati batas rating.`,
        componentId: c.id,
      });
    }

    if (rt.tripped && c.type === 'mcb') {
      issues.push({
        id: `trip_${c.id}`,
        severity: 'error',
        code: 'MCB_TRIPPED',
        title: `MCB ${c.label} Trip`,
        message: `${c.label} memutus rangkaian akibat overload (> ${c.params.tripCurrent ?? 6}A).`,
        componentId: c.id,
      });
    }

    if (rt.tripped && c.type === 'rcd') {
      issues.push({
        id: `rcd_${c.id}`,
        severity: 'error',
        code: 'RCD_TRIPPED',
        title: `RCD ${c.label} Trip`,
        message: `${c.label} mendeteksi kebocoran arus ke tanah melebihi ${((c.params.tripCurrent ?? 0.03) * 1000).toFixed(0)} mA.`,
        componentId: c.id,
      });
    }

    // Short circuit check on sources
    if (SOURCE_TYPES.has(c.type) && c.params.enabled !== false) {
      const iAbs = Math.abs(rt.current);
      const rInt = Math.max(0.01, c.params.internalResistance ?? 0.2);
      const vNom = c.params.voltage ?? 9;
      if (iAbs > 6 && Math.abs(rt.voltage) < vNom * 0.4 && vNom > 0.5) {
        issues.push({
          id: `short_${c.id}`,
          severity: 'error',
          code: 'SHORT_CIRCUIT',
          title: `Hubung Singkat pada ${c.label}`,
          message: `Arus sangat besar (${iAbs.toFixed(1)} A) terdeteksi. Tambahkan beban/resistor atau periksa sambungan kabel.`,
          componentId: c.id,
        });
      } else if (iAbs > vNom / (rInt * 1.4) && vNom > 2) {
        issues.push({
          id: `short_hi_${c.id}`,
          severity: 'error',
          code: 'SHORT_CIRCUIT',
          title: `Hubung Singkat (${c.label})`,
          message: `Jalur mendekati nol hambatan. Arus mencapai ${iAbs.toFixed(1)} A.`,
          componentId: c.id,
        });
      }
    }

    // Reversed LED
    if (c.type === 'led' && rt.reverseBiased && hasLiveSource && Math.abs(rt.voltage) > 0.8) {
      issues.push({
        id: `rev_led_${c.id}`,
        severity: 'warning',
        code: 'REVERSE_LED',
        title: `Polaritas ${c.label} Terbalik`,
        message: `LED dipasang reverse-bias (V = ${rt.voltage.toFixed(2)} V). Putar 180° agar menyala.`,
        componentId: c.id,
      });
    }

    // Reversed electrolytic capacitor
    if ((c.type === 'cap_electrolytic' || c.type === 'supercap') && rt.reverseBiased) {
      issues.push({
        id: `rev_cap_${c.id}`,
        severity: 'error',
        code: 'REVERSE_CAP',
        title: `Polaritas ${c.label} Terbalik`,
        message: `Kapasitor elektrolit tidak boleh menerima tegangan terbalik (${rt.voltage.toFixed(2)} V)!`,
        componentId: c.id,
      });
    }

    // Overvoltage capacitor
    if (CAP_TYPES.has(c.type) && rt.overvoltage) {
      issues.push({
        id: `ov_cap_${c.id}`,
        severity: 'warning',
        code: 'OVERVOLTAGE',
        title: `Tegangan ${c.label} Melebihi Rating`,
        message: `Tegangan ${Math.abs(rt.voltage).toFixed(1)}V melewati rating ${c.params.voltageRating ?? 25}V.`,
        componentId: c.id,
      });
    }

    // Overcurrent LED / Overheating resistor
    if (rt.overcurrent && c.type === 'led') {
      issues.push({
        id: `oc_led_${c.id}`,
        severity: 'warning',
        code: 'OVERCURRENT',
        title: `Arus ${c.label} Terlalu Besar`,
        message: `Arus ${(rt.current * 1000).toFixed(1)} mA berisiko merusak LED. Tambahkan resistor pembatas.`,
        componentId: c.id,
      });
    }
    if (rt.overheating) {
      issues.push({
        id: `oh_${c.id}`,
        severity: 'warning',
        code: 'OVERHEATING',
        title: `Daya ${c.label} Berlebih`,
        message: `Disipasi ${rt.power.toFixed(2)} W melebihi rating ${c.params.powerRating ?? 0.5} W.`,
        componentId: c.id,
      });
    }

    // Ohmmeter on energized circuit
    if (rt.meterWarning) {
      issues.push({
        id: `ohm_${c.id}`,
        severity: 'warning',
        code: 'OHMMETER_LIVE',
        title: `Peringatan ${c.label}`,
        message: rt.meterWarning,
        componentId: c.id,
      });
    }
  }

  // AC/DC safety warning (educational notice)
  if (hasHighVoltageAC) {
    issues.push({
      id: 'hv_ac_safety',
      severity: 'info',
      code: 'HIGH_VOLTAGE_AC',
      title: 'Peringatan Simulasi AC Tegangan Tinggi',
      message: 'Sumber AC ≥ 50V hanya untuk simulasi edukasi. Jangan menyambungkan ke jaringan listrik PLN nyata.',
    });
  }

  // Floating node notice (only when circuit has wires so empty workspace stays clean)
  if (wires.length > 0 && floatingNodes.size > 0 && components.length > 1) {
    issues.push({
      id: 'floating_nodes',
      severity: 'info',
      code: 'FLOATING_NODE',
      title: `${floatingNodes.size} Terminal Belum Terhubung`,
      message: 'Beberapa terminal masih terbuka (open circuit) dan tidak membentuk lintasan tertutup.',
    });
  }

  // Suppress wire runtime unused lint
  void wireRuntime;

  return issues;
}
