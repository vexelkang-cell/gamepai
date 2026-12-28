import { CircuitComponent, ComponentRuntime, ViewMode } from '../sim/types';
import {
  formatCurrent,
  formatResistance,
  formatVoltage,
  getResistorColorBands,
} from '../sim/units';
import { getCatalogEntry } from '../sim/catalog';

const INK = '#0f172a';
const INK_MUTED = '#475569';
const PAPER = '#ffffff';

export function drawComponentSymbol(
  ctx: CanvasRenderingContext2D,
  comp: CircuitComponent,
  rt: ComponentRuntime | undefined,
  viewMode: ViewMode,
  showLabels: boolean,
  showValues: boolean,
  isSelected: boolean,
  hasError: boolean,
  hasWarning: boolean,
  animTime: number
) {
  ctx.save();
  ctx.translate(comp.x, comp.y);

  const entry = getCatalogEntry(comp.type);

  // Selection or fault outline (unrotated box)
  if (isSelected || hasError || hasWarning) {
    const pad = 8;
    const hw = (comp.rotation % 180 === 0 ? entry.width : entry.height) / 2 + pad;
    const hh = (comp.rotation % 180 === 0 ? entry.height : entry.width) / 2 + pad;
    ctx.save();
    if (hasError) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.09)';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
    } else if (isSelected) {
      ctx.fillStyle = 'rgba(14, 165, 233, 0.08)';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.08)';
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
    }
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, hw * 2, hh * 2, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Rotate body for component orientation
  ctx.save();
  ctx.rotate((comp.rotation * Math.PI) / 180);
  ctx.strokeStyle = INK;
  ctx.fillStyle = PAPER;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const physical = viewMode === 'component';

  switch (comp.type) {
    case 'battery_1_5v':
    case 'battery_3v':
    case 'battery_9v':
    case 'battery_12v':
    case 'battery_24v':
    case 'battery_48v':
    case 'battery_pack':
      drawBattery(ctx, comp, physical);
      break;
    case 'dc_supply':
    case 'dc_adj_supply':
      drawDCSupply(ctx, comp, physical);
      break;
    case 'solar_panel':
      drawSolarPanel(ctx, comp, physical);
      break;
    case 'ac_source':
    case 'ac_supply_220v':
    case 'ac_supply_110v':
    case 'ac_supply_24v':
    case 'ac_supply_12v':
      drawACSource(ctx, comp, physical, animTime);
      break;
    case 'ground':
      drawGround(ctx, false);
      break;
    case 'pe_ground':
      drawGround(ctx, true);
      break;
    case 'resistor':
    case 'load_resistor':
    case 'resistor_network':
      drawResistor(ctx, comp, rt, physical);
      break;
    case 'var_resistor':
      drawResistor(ctx, comp, rt, physical);
      drawDiagonalArrow(ctx);
      break;
    case 'potentiometer':
      drawPotentiometer(ctx, comp, physical);
      break;
    case 'ldr':
      drawResistor(ctx, comp, rt, physical);
      drawLightArrows(ctx, -20, -24, true);
      break;
    case 'thermistor':
      drawResistor(ctx, comp, rt, physical);
      ctx.beginPath();
      ctx.moveTo(-18, 16);
      ctx.lineTo(14, -14);
      ctx.lineTo(20, -14);
      ctx.stroke();
      break;
    case 'heater':
      drawHeater(ctx, rt);
      break;
    case 'lamp_incandescent':
    case 'lamp_neon':
    case 'lamp_indicator':
    case 'house_lamp':
    case 'lamp_holder':
      drawLamp(ctx, comp, rt, physical);
      break;
    case 'lamp_led':
      drawLEDLamp(ctx, comp, rt);
      break;
    case 'buzzer':
    case 'bell':
      drawBuzzer(ctx, comp, rt, animTime);
      break;
    case 'fan_load':
    case 'fan_motor':
      drawFanMotor(ctx, comp, rt, physical);
      break;
    case 'dc_motor':
    case 'ac_motor':
    case 'stepper_motor':
      drawMotor(ctx, comp, rt, physical);
      break;
    case 'generator':
    case 'dynamo':
      drawGenerator(ctx, comp, rt, animTime);
      break;
    case 'diode':
    case 'schottky':
    case 'zener':
    case 'photodiode':
      drawDiode(ctx, comp, rt, physical);
      break;
    case 'led':
      drawLED(ctx, comp, rt, physical);
      break;
    case 'bridge_rectifier':
      drawBridgeRectifier(ctx, rt);
      break;
    case 'bjt_npn':
    case 'bjt_pnp':
      drawBJT(ctx, comp.type === 'bjt_npn', rt);
      break;
    case 'mosfet_n':
    case 'mosfet_p':
      drawMOSFET(ctx, comp.type === 'mosfet_n', rt);
      break;
    case 'scr':
    case 'triac':
      drawThyristor(ctx, comp.type === 'triac', rt);
      break;
    case 'cap_ceramic':
    case 'cap_film':
    case 'ac_cap':
    case 'cap_variable':
      drawCapacitor(ctx, comp, false, physical);
      break;
    case 'cap_electrolytic':
    case 'supercap':
      drawCapacitor(ctx, comp, true, physical);
      break;
    case 'inductor':
    case 'coil':
    case 'var_inductor':
      drawInductor(ctx, comp, physical);
      break;
    case 'transformer':
      drawTransformer(ctx, comp, rt);
      break;
    case 'spst':
    case 'toggle_switch':
    case 'wall_switch':
    case 'limit_switch':
    case 'thermal_switch':
      drawSPST(ctx, comp, rt, physical);
      break;
    case 'push_no':
    case 'push_nc':
      drawPushButton(ctx, comp);
      break;
    case 'spdt':
      drawSPDT(ctx, comp);
      break;
    case 'dpst':
      drawDPST(ctx, comp);
      break;
    case 'dpdt':
      drawDPDT(ctx, comp);
      break;
    case 'relay':
      drawRelay(ctx, rt);
      break;
    case 'fuse':
    case 'fuse_box':
      drawFuse(ctx, comp, rt);
      break;
    case 'mcb':
      drawMCB(ctx, comp, rt);
      break;
    case 'rcd':
      drawRCD(ctx, comp, rt);
      break;
    case 'voltmeter':
      drawMeter(ctx, 'V', rt, '#0284c7', comp.rotation);
      break;
    case 'ammeter':
      drawMeter(ctx, 'A', rt, '#dc2626', comp.rotation);
      break;
    case 'ohmmeter':
      drawMeter(ctx, 'Ω', rt, '#d97706', comp.rotation);
      break;
    case 'multimeter':
      drawMultimeter(ctx, comp, rt);
      break;
    case 'wattmeter':
      drawWattmeter(ctx, rt, comp.rotation);
      break;
    case 'freq_meter':
      drawMeter(ctx, 'Hz', rt, '#7c3aed', comp.rotation);
      break;
    case 'ac_outlet':
      drawOutlet(ctx, false);
      break;
    case 'ac_plug':
      drawOutlet(ctx, true);
      break;
    case 'junction_box':
      drawJunctionBox(ctx);
      break;
    case 'terminal_block':
      drawTerminalBlock(ctx);
      break;
    case 'logic_source':
    case 'logic_clock':
      drawLogicSource(ctx, comp, rt);
      break;
    case 'logic_probe':
      drawLogicProbe(ctx, rt);
      break;
    case 'gate_and':
    case 'gate_or':
    case 'gate_not':
    case 'gate_nand':
    case 'gate_nor':
    case 'gate_xor':
      drawGate(ctx, comp.type, rt);
      break;
    case 'junction':
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
  }

  ctx.restore(); // undo rotation

  // Crisp unrotated label & live value caption (never overlaps vertical terminal wires!)
  if (comp.type !== 'junction' && comp.type !== 'ground' && comp.type !== 'pe_ground') {
    const isVertComp =
      comp.type.startsWith('battery') ||
      comp.type.startsWith('dc_') ||
      comp.type.startsWith('ac_source') ||
      comp.type.startsWith('ac_supply') ||
      comp.type === 'solar_panel';
    const isVert = comp.rotation % 180 !== 0;
    const verticallyTall = isVert ? !isVertComp : isVertComp;
    const bodyHalfW = (isVert ? entry.height : entry.width) / 2;
    const bodyHalfH = (isVert ? entry.width : entry.height) / 2;

    const valText = showValues ? getComponentCaption(comp, rt) : '';

    const drawHaloText = (text: string, x: number, y: number, color: string, font: string, align: CanvasTextAlign = 'center') => {
      ctx.font = font;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.92)';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
    };

    if (verticallyTall) {
      // Place label & value cleanly to the left of vertical bodies so wires stay unobstructed
      const lx = -bodyHalfW - 8;
      if (showLabels) {
        drawHaloText(comp.label, lx, valText ? -8 : 0, '#0f172a', '600 11px "Plus Jakarta Sans", sans-serif', 'right');
      }
      if (valText) {
        drawHaloText(valText, lx, showLabels ? 7 : 0, rt?.blown || rt?.tripped ? '#dc2626' : '#334155', '500 10px "IBM Plex Mono", monospace', 'right');
      }
    } else {
      if (showLabels) {
        drawHaloText(comp.label, 0, -bodyHalfH - 11, '#0f172a', '600 11px "Plus Jakarta Sans", sans-serif', 'center');
      }
      if (valText) {
        drawHaloText(valText, 0, bodyHalfH + 13, rt?.blown || rt?.tripped ? '#dc2626' : '#334155', '500 10px "IBM Plex Mono", monospace', 'center');
      }
    }
  }

  ctx.restore();
}

function getComponentCaption(comp: CircuitComponent, rt?: ComponentRuntime): string {
  const p = comp.params;
  if (rt?.blown) return 'PUTUS';
  if (rt?.tripped) return 'TRIP';
  switch (comp.type) {
    case 'battery_1_5v':
    case 'battery_3v':
    case 'battery_9v':
    case 'battery_12v':
    case 'battery_24v':
    case 'battery_48v':
    case 'battery_pack':
    case 'dc_supply':
    case 'dc_adj_supply':
      return `${(p.voltage ?? 9).toFixed(p.voltage && p.voltage % 1 !== 0 ? 1 : 0)}V`;
    case 'solar_panel':
      return `${Math.round(p.lightIntensity ?? 80)}%`;
    case 'ac_source':
    case 'ac_supply_220v':
    case 'ac_supply_110v':
    case 'ac_supply_24v':
    case 'ac_supply_12v':
      return `${p.voltage ?? 12}V~ ${p.frequency ?? 50}Hz`;
    case 'resistor':
    case 'load_resistor':
    case 'resistor_network':
    case 'heater':
      return formatResistance(p.resistance ?? 100);
    case 'var_resistor':
    case 'potentiometer':
      return `${formatResistance((p.resistance ?? 1000) * (p.wiper ?? 0.5))}`;
    case 'ldr':
      return `${Math.round(p.lightIntensity ?? 50)}%`;
    case 'thermistor':
      return `${Math.round(p.temperature ?? 25)}°C`;
    case 'cap_ceramic':
    case 'cap_electrolytic':
    case 'cap_film':
    case 'cap_variable':
    case 'supercap':
    case 'ac_cap': {
      const c = p.capacitance ?? 100e-6;
      const lbl = c >= 1 ? `${c}F` : c >= 1e-6 ? `${Math.round(c * 1e6)}µF` : c >= 1e-9 ? `${Math.round(c * 1e9)}nF` : `${Math.round(c * 1e12)}pF`;
      return rt?.capVoltage !== undefined ? `${lbl} · ${rt.capVoltage.toFixed(1)}V` : lbl;
    }
    case 'inductor':
    case 'coil':
    case 'var_inductor': {
      const l = p.inductance ?? 0.1;
      return l >= 1 ? `${l}H` : `${Math.round(l * 1000)}mH`;
    }
    case 'transformer':
      return `${p.primaryTurns ?? 220}:${p.secondaryTurns ?? 12}`;
    case 'fuse':
    case 'fuse_box':
      return `${p.fuseRating ?? 1}A`;
    case 'mcb':
      return `${p.tripCurrent ?? 6}A`;
    case 'dc_motor':
    case 'ac_motor':
    case 'fan_motor':
    case 'fan_load':
      return rt?.rpm ? `${Math.round(Math.abs(rt.rpm))} RPM` : '0 RPM';
    case 'generator':
    case 'dynamo':
      return `${Math.round(p.driveRpm ?? 600)} RPM`;
    case 'voltmeter':
      return rt?.meterValue !== undefined ? formatVoltage(rt.meterValue) : '0.00 V';
    case 'ammeter':
      return rt?.meterValue !== undefined ? formatCurrent(rt.meterValue) : '0.00 mA';
    case 'ohmmeter':
      return rt?.meterWarning ? 'LIVE!' : formatResistance(rt?.meterValue ?? Infinity);
    case 'multimeter':
      if (rt?.meterWarning) return 'LIVE!';
      if (p.meterMode === 'I') return formatCurrent(rt?.meterValue ?? 0);
      if (p.meterMode === 'R') return formatResistance(rt?.meterValue ?? Infinity);
      if (p.meterMode === 'CONT') return rt?.meterUnit ?? 'OPEN';
      return formatVoltage(rt?.meterValue ?? 0);
    case 'wattmeter':
      return `${(rt?.meterValue ?? 0).toFixed(2)} W`;
    case 'freq_meter':
      return `${(rt?.meterValue ?? 0).toFixed(1)} Hz`;
    case 'lamp_incandescent':
    case 'house_lamp':
    case 'lamp_led':
      return rt?.current && Math.abs(rt.current) > 0.001 ? formatCurrent(Math.abs(rt.current)) : `${p.ratedVoltage ?? 9}V`;
    case 'led':
      return rt?.conducting ? formatCurrent(rt.current) : 'LED';
    case 'zener':
      return `Vz ${p.zenerVoltage ?? 5.1}V`;
    default:
      return '';
  }
}

function drawBattery(ctx: CanvasRenderingContext2D, comp: CircuitComponent, physical: boolean) {
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(0, -14);
  ctx.moveTo(0, 14);
  ctx.lineTo(0, 40);
  ctx.stroke();

  if (physical) {
    // Physical battery body
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-16, -20, 32, 42, 4);
    ctx.fill();
    ctx.stroke();
    // Copper top band
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-15, -19, 30, 11);
    // Brass positive terminal nub
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-6, -24, 12, 4);
    // Voltage text
    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 9px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${comp.params.voltage ?? 9}V`, 0, 8);
    // Polarity signs
    ctx.fillStyle = '#dc2626';
    ctx.font = '700 11px sans-serif';
    ctx.fillText('+', 10, -28);
    ctx.fillStyle = '#0f172a';
    ctx.fillText('−', 10, 29);
  } else {
    // IEC schematic double-plate battery symbol
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-18, -14);
    ctx.lineTo(18, -14);
    ctx.moveTo(-18, 4);
    ctx.lineTo(18, 4);
    ctx.stroke();

    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(-9, -5);
    ctx.lineTo(9, -5);
    ctx.moveTo(-9, 13);
    ctx.lineTo(9, 13);
    ctx.stroke();

    // Red + sign
    ctx.fillStyle = '#dc2626';
    ctx.font = '700 12px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', 16, -26);
    ctx.fillStyle = '#334155';
    ctx.fillText('−', 16, 26);
  }
}

function drawDCSupply(ctx: CanvasRenderingContext2D, comp: CircuitComponent, physical: boolean) {
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(0, -22);
  ctx.moveTo(0, 22);
  ctx.lineTo(0, 40);
  ctx.stroke();

  ctx.fillStyle = physical ? '#0f172a' : PAPER;
  ctx.strokeStyle = comp.params.enabled === false ? '#94a3b8' : INK;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = physical ? '#38bdf8' : INK;
  ctx.font = '700 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DC', 0, -2);
  ctx.fillStyle = physical ? '#f8fafc' : INK_MUTED;
  ctx.font = '600 8px "IBM Plex Mono", monospace';
  ctx.fillText(`${comp.params.voltage ?? 5}V`, 0, 9);

  ctx.fillStyle = '#dc2626';
  ctx.font = '700 11px monospace';
  ctx.fillText('+', 14, -28);
  ctx.fillStyle = INK_MUTED;
  ctx.fillText('−', 14, 28);
}

function drawSolarPanel(ctx: CanvasRenderingContext2D, comp: CircuitComponent, physical: boolean) {
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(0, -20);
  ctx.moveTo(0, 20);
  ctx.lineTo(0, 40);
  ctx.stroke();

  ctx.fillStyle = physical ? '#1e3a8a' : '#eff6ff';
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-24, -20, 48, 40, 3);
  ctx.fill();
  ctx.stroke();

  // Grid cells
  ctx.strokeStyle = physical ? '#60a5fa' : '#93c5fd';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-8, -20);
  ctx.lineTo(-8, 20);
  ctx.moveTo(8, -20);
  ctx.lineTo(8, 20);
  ctx.moveTo(-24, 0);
  ctx.lineTo(24, 0);
  ctx.stroke();

  // Sun indicator
  const light = comp.params.lightIntensity ?? 80;
  ctx.fillStyle = light > 30 ? '#eab308' : '#94a3b8';
  ctx.beginPath();
  ctx.arc(-26, -24, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawACSource(
  ctx: CanvasRenderingContext2D,
  comp: CircuitComponent,
  physical: boolean,
  animTime: number
) {
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(0, -22);
  ctx.moveTo(0, 22);
  ctx.lineTo(0, 40);
  ctx.stroke();

  const isHV = (comp.params.voltage ?? 12) >= 50;
  ctx.fillStyle = physical ? '#1e293b' : isHV ? '#fff7ed' : PAPER;
  ctx.strokeStyle = isHV ? '#b45309' : INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Animated wave inside circle
  const wf = comp.params.waveform ?? 'sine';
  ctx.strokeStyle = physical ? '#fbbf24' : '#b45309';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const phase = animTime * 4;
  for (let i = -13; i <= 13; i++) {
    const t = (i / 13) * Math.PI + phase;
    let y = 0;
    if (wf === 'square') y = Math.sin(t) >= 0 ? -7 : 7;
    else if (wf === 'triangle') y = (2 / Math.PI) * Math.asin(Math.sin(t)) * -8;
    else y = -Math.sin(t) * 8;
    if (i === -13) ctx.moveTo(i, y);
    else ctx.lineTo(i, y);
  }
  ctx.stroke();

  // L & N tags
  ctx.fillStyle = '#92400e';
  ctx.font = '700 9px "IBM Plex Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('L', 9, -29);
  ctx.fillStyle = '#2563eb';
  ctx.fillText('N', 9, 30);
}

function drawGround(ctx: CanvasRenderingContext2D, isPE: boolean) {
  ctx.strokeStyle = isPE ? '#16a34a' : INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(0, 0);
  ctx.moveTo(-14, 0);
  ctx.lineTo(14, 0);
  ctx.moveTo(-9, 6);
  ctx.lineTo(9, 6);
  ctx.moveTo(-4, 12);
  ctx.lineTo(4, 12);
  ctx.stroke();
  if (isPE) {
    ctx.beginPath();
    ctx.arc(0, 4, 15, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function drawResistor(
  ctx: CanvasRenderingContext2D,
  comp: CircuitComponent,
  rt: ComponentRuntime | undefined,
  physical: boolean
) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-22, 0);
  ctx.moveTo(22, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  if (physical) {
    // Physical beige axial resistor with real color bands!
    ctx.fillStyle = rt?.overheating ? '#fca5a5' : '#fde68a';
    ctx.strokeStyle = rt?.overheating ? '#dc2626' : '#92400e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-22, -9, 44, 18, 6);
    ctx.fill();
    ctx.stroke();

    const bands = getResistorColorBands(comp.params.resistance ?? 1000);
    const bx = [-14, -6, 2, 12];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = bands[i];
      ctx.fillRect(bx[i], -8.5, 4, 17);
    }
  } else {
    // IEC rectangular resistor symbol
    ctx.fillStyle = rt?.overheating ? '#fee2e2' : PAPER;
    ctx.strokeStyle = rt?.overheating ? '#dc2626' : INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.rect(-22, -8, 44, 16);
    ctx.fill();
    ctx.stroke();
  }
}

function drawPotentiometer(ctx: CanvasRenderingContext2D, comp: CircuitComponent, physical: boolean) {
  drawResistor(ctx, comp, undefined, physical);
  const pos = comp.params.wiper ?? 0.5;
  const wx = -18 + pos * 36;
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -40);
  ctx.lineTo(0, -24);
  ctx.lineTo(wx, -24);
  ctx.lineTo(wx, -10);
  ctx.stroke();
  // Arrow tip
  ctx.fillStyle = '#0284c7';
  ctx.beginPath();
  ctx.moveTo(wx, -9);
  ctx.lineTo(wx - 4, -15);
  ctx.lineTo(wx + 4, -15);
  ctx.closePath();
  ctx.fill();
}

function drawDiagonalArrow(ctx: CanvasRenderingContext2D) {
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-18, 16);
  ctx.lineTo(18, -16);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(18, -16);
  ctx.lineTo(11, -15);
  ctx.moveTo(18, -16);
  ctx.lineTo(16, -9);
  ctx.stroke();
}

function drawLightArrows(ctx: CanvasRenderingContext2D, x: number, y: number, inward: boolean) {
  ctx.save();
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 1.6;
  const dir = inward ? 1 : -1;
  for (let i = 0; i < 2; i++) {
    const ox = x + i * 9;
    ctx.beginPath();
    ctx.moveTo(ox, y);
    ctx.lineTo(ox + dir * 7, y + dir * 10);
    ctx.stroke();
    ctx.beginPath();
    const tx = ox + dir * 7;
    const ty = y + dir * 10;
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - dir * 4, ty);
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx, ty - dir * 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHeater(ctx: CanvasRenderingContext2D, rt?: ComponentRuntime) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-22, 0);
  ctx.moveTo(22, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();
  const hot = (rt?.power ?? 0) > 1;
  ctx.fillStyle = hot ? '#fed7aa' : PAPER;
  ctx.strokeStyle = hot ? '#ea580c' : INK;
  ctx.beginPath();
  ctx.rect(-22, -10, 44, 20);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-14, -10);
  ctx.lineTo(-14, 10);
  ctx.moveTo(0, -10);
  ctx.lineTo(0, 10);
  ctx.moveTo(14, -10);
  ctx.lineTo(14, 10);
  ctx.stroke();
}

function drawLamp(
  ctx: CanvasRenderingContext2D,
  comp: CircuitComponent,
  rt: ComponentRuntime | undefined,
  physical: boolean
) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  const b = rt?.blown ? 0 : Math.min(1.4, rt?.brightness ?? 0);
  const color = comp.params.ledColor ?? '#fde047';

  // Glow halo proportional to brightness!
  if (b > 0.08) {
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 26 + b * 24);
    grad.addColorStop(0, comp.type === 'lamp_indicator' ? color : 'rgba(254, 240, 138, 0.95)');
    grad.addColorStop(0.45, comp.type === 'lamp_indicator' ? `${color}66` : 'rgba(250, 204, 21, 0.45)');
    grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 26 + b * 24, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = rt?.blown
    ? '#334155'
    : b > 0.08
      ? comp.type === 'lamp_indicator'
        ? color
        : `rgba(254, 249, 195, ${0.4 + Math.min(0.6, b * 0.6)})`
      : physical
        ? '#f1f5f9'
        : PAPER;
  ctx.strokeStyle = rt?.blown ? '#dc2626' : b > 0.5 ? '#ca8a04' : INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (rt?.blown) {
    ctx.strokeStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(8, 8);
    ctx.moveTo(8, -8);
    ctx.lineTo(-8, 8);
    ctx.stroke();
  } else if (physical) {
    // Filament arch
    ctx.strokeStyle = b > 0.1 ? '#f59e0b' : '#64748b';
    ctx.beginPath();
    ctx.moveTo(-8, 12);
    ctx.lineTo(-8, -2);
    ctx.lineTo(-4, -6);
    ctx.lineTo(0, -1);
    ctx.lineTo(4, -6);
    ctx.lineTo(8, -2);
    ctx.lineTo(8, 12);
    ctx.stroke();
  } else {
    // IEC cross-in-circle lamp symbol
    ctx.beginPath();
    ctx.moveTo(-14, -14);
    ctx.lineTo(14, 14);
    ctx.moveTo(14, -14);
    ctx.lineTo(-14, 14);
    ctx.stroke();
  }
}

function drawLEDLamp(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt?: ComponentRuntime) {
  drawLamp(ctx, comp, rt, false);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 8px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LED', 0, 0);
}

function drawBuzzer(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt: ComponentRuntime | undefined, animTime: number) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-20, 0);
  ctx.moveTo(20, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();
  const active = Boolean(rt?.conducting);
  ctx.fillStyle = active ? '#fef3c7' : '#e2e8f0';
  ctx.strokeStyle = active ? '#d97706' : INK;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.stroke();
  if (active) {
    const r = 24 + (animTime * 20) % 8;
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, -0.7, 0.7);
    ctx.stroke();
  }
  void comp;
}

function drawMotor(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt: ComponentRuntime | undefined, physical: boolean) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillStyle = physical ? '#334155' : PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotor spinning line
  const angle = rt?.angle ?? 0;
  ctx.save();
  ctx.rotate(angle);
  ctx.strokeStyle = Math.abs(rt?.rpm ?? 0) > 5 ? '#0284c7' : '#94a3b8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.lineTo(16, 0);
  ctx.moveTo(11, -5);
  ctx.lineTo(16, 0);
  ctx.lineTo(11, 5);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.rotate((-comp.rotation * Math.PI) / 180);
  ctx.fillStyle = physical ? '#f8fafc' : INK;
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(comp.type === 'ac_motor' ? 'M~' : 'M', 0, 0);
  ctx.restore();
}

function drawFanMotor(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt: ComponentRuntime | undefined, physical: boolean) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillStyle = physical ? '#0f172a' : '#f8fafc';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.rotate(rt?.angle ?? 0);
  ctx.fillStyle = Math.abs(rt?.rpm ?? 0) > 5 ? '#0ea5e9' : '#64748b';
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.ellipse(10, 0, 8, 4, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  void comp;
}

function drawGenerator(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt: ComponentRuntime | undefined, animTime: number) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillStyle = '#ecfdf5';
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const spinning = (comp.params.driveRpm ?? 0) > 0 && comp.params.enabled !== false;
  if (spinning) {
    ctx.save();
    ctx.rotate(animTime * Math.min(18, (comp.params.driveRpm ?? 300) / 100));
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.rotate((-comp.rotation * Math.PI) / 180);
  ctx.fillStyle = '#065f46';
  ctx.font = '700 14px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('G', 0, 0);
  ctx.restore();
  void rt;
}

function drawDiode(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt: ComponentRuntime | undefined, physical: boolean) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  if (physical) {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-14, -7, 28, 14, 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(6, -7, 5, 14);
  } else {
    ctx.fillStyle = rt?.conducting ? '#0f172a' : PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, -11);
    ctx.lineTo(-10, 11);
    ctx.lineTo(10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cathode bar
    ctx.beginPath();
    if (comp.type === 'zener') {
      ctx.moveTo(5, -11);
      ctx.lineTo(10, -11);
      ctx.lineTo(10, 11);
      ctx.lineTo(15, 11);
    } else if (comp.type === 'schottky') {
      ctx.moveTo(6, -9);
      ctx.lineTo(6, -12);
      ctx.lineTo(10, -12);
      ctx.lineTo(10, 12);
      ctx.lineTo(14, 12);
      ctx.lineTo(14, 9);
    } else {
      ctx.moveTo(10, -11);
      ctx.lineTo(10, 11);
    }
    ctx.stroke();
  }

  if (comp.type === 'photodiode') {
    drawLightArrows(ctx, -12, -26, true);
  }
}

function drawLED(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt: ComponentRuntime | undefined, physical: boolean) {
  const color = comp.params.ledColor ?? '#ef4444';
  const b = Math.min(1.3, rt?.brightness ?? 0);

  if (b > 0.05) {
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 22 + b * 20);
    grad.addColorStop(0, color);
    grad.addColorStop(0.5, `${color}55`);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 22 + b * 20, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  if (physical) {
    ctx.fillStyle = b > 0.08 ? color : `${color}88`;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Flat cathode edge
    ctx.beginPath();
    ctx.moveTo(10, -7);
    ctx.lineTo(10, 7);
    ctx.stroke();
  } else {
    ctx.fillStyle = b > 0.08 ? color : PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, -11);
    ctx.lineTo(-10, 11);
    ctx.lineTo(10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(10, -11);
    ctx.lineTo(10, 11);
    ctx.stroke();
    drawLightArrows(ctx, 2, -16, false);
  }
}

function drawBridgeRectifier(ctx: CanvasRenderingContext2D, rt?: ComponentRuntime) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-28, 0);
  ctx.moveTo(28, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(0, -40);
  ctx.lineTo(0, -28);
  ctx.moveTo(0, 28);
  ctx.lineTo(0, 40);
  ctx.stroke();

  ctx.fillStyle = rt?.conducting ? '#eff6ff' : PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(28, 0);
  ctx.lineTo(0, 28);
  ctx.lineTo(-28, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.font = '700 10px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#dc2626';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('+', 0, -16);
  ctx.fillStyle = '#0f172a';
  ctx.fillText('−', 0, 16);
  ctx.fillStyle = '#92400e';
  ctx.fillText('~', -15, 0);
  ctx.fillText('~', 15, 0);
}

function drawBJT(ctx: CanvasRenderingContext2D, isNpn: boolean, rt?: ComponentRuntime) {
  ctx.fillStyle = rt?.conducting ? '#f0f9ff' : PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(4, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Base lead and bar
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-4, 0);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-4, -14);
  ctx.lineTo(-4, 14);
  ctx.stroke();

  // Collector & Emitter
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, -6);
  ctx.lineTo(20, -24);
  ctx.lineTo(20, -40);
  ctx.moveTo(-4, 6);
  ctx.lineTo(20, 24);
  ctx.lineTo(20, 40);
  ctx.stroke();

  // Emitter arrow
  ctx.fillStyle = INK;
  if (isNpn) {
    ctx.beginPath();
    ctx.moveTo(15, 20);
    ctx.lineTo(7, 18);
    ctx.lineTo(12, 12);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(1, -10);
    ctx.lineTo(9, -12);
    ctx.lineTo(5, -18);
    ctx.closePath();
    ctx.fill();
  }
}

function drawMOSFET(ctx: CanvasRenderingContext2D, isN: boolean, rt?: ComponentRuntime) {
  ctx.fillStyle = rt?.conducting ? '#f0f9ff' : PAPER;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(4, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-8, 0);
  ctx.moveTo(-8, -12);
  ctx.lineTo(-8, 12);
  ctx.stroke();

  // Channel broken bar
  ctx.beginPath();
  ctx.moveTo(-2, -14);
  ctx.lineTo(-2, -6);
  ctx.moveTo(-2, -3);
  ctx.lineTo(-2, 3);
  ctx.moveTo(-2, 6);
  ctx.lineTo(-2, 14);
  ctx.stroke();

  // D / S leads
  ctx.beginPath();
  ctx.moveTo(-2, -10);
  ctx.lineTo(20, -10);
  ctx.lineTo(20, -40);
  ctx.moveTo(-2, 10);
  ctx.lineTo(20, 10);
  ctx.lineTo(20, 40);
  ctx.moveTo(-2, 0);
  ctx.lineTo(20, 0);
  ctx.lineTo(20, 10);
  ctx.stroke();

  ctx.font = '700 8px monospace';
  ctx.fillStyle = INK;
  ctx.fillText(isN ? 'N' : 'P', -16, -12);
}

function drawThyristor(ctx: CanvasRenderingContext2D, isTriac: boolean, rt?: ComponentRuntime) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-10, 0);
  ctx.moveTo(10, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(10, 8);
  ctx.lineTo(10, 24);
  ctx.lineTo(0, 24);
  ctx.lineTo(0, 40);
  ctx.stroke();

  ctx.fillStyle = rt?.conducting ? '#0f172a' : PAPER;
  ctx.beginPath();
  ctx.moveTo(-10, -10);
  ctx.lineTo(-10, 10);
  ctx.lineTo(10, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (isTriac) {
    ctx.beginPath();
    ctx.moveTo(10, -10);
    ctx.lineTo(10, 10);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(10, -10);
    ctx.lineTo(10, 10);
    ctx.stroke();
  }
}

function drawCapacitor(
  ctx: CanvasRenderingContext2D,
  comp: CircuitComponent,
  polarized: boolean,
  physical: boolean
) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-5, 0);
  ctx.moveTo(5, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  if (physical && polarized) {
    ctx.fillStyle = '#1e3a8a';
    ctx.strokeStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-14, -14, 28, 28, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(6, -13, 6, 26);
  } else {
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-5, -16);
    ctx.lineTo(-5, 16);
    ctx.stroke();
    ctx.beginPath();
    if (polarized) {
      ctx.arc(14, 0, 18, Math.PI * 0.72, Math.PI * 1.28);
    } else {
      ctx.moveTo(5, -16);
      ctx.lineTo(5, 16);
    }
    ctx.stroke();
  }

  if (polarized) {
    ctx.fillStyle = '#dc2626';
    ctx.font = '700 10px monospace';
    ctx.fillText('+', -18, -14);
  }
  if (comp.type === 'cap_variable') drawDiagonalArrow(ctx);
}

function drawInductor(ctx: CanvasRenderingContext2D, comp: CircuitComponent, physical: boolean) {
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.strokeStyle = physical ? '#b45309' : INK;
  ctx.lineWidth = physical ? 2.6 : 2;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const cx = -18 + i * 12;
    ctx.arc(cx, 0, 6, Math.PI, 0, false);
  }
  ctx.stroke();

  if (comp.type === 'var_inductor') drawDiagonalArrow(ctx);
}

function drawTransformer(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt?: ComponentRuntime) {
  ctx.beginPath();
  ctx.moveTo(-40, -20);
  ctx.lineTo(-14, -20);
  ctx.moveTo(-40, 20);
  ctx.lineTo(-14, 20);
  ctx.moveTo(40, -20);
  ctx.lineTo(14, -20);
  ctx.moveTo(40, 20);
  ctx.lineTo(14, 20);
  ctx.stroke();

  // Primary & secondary coils
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    ctx.arc(-14, -15 + i * 10, 5, -Math.PI / 2, Math.PI / 2, false);
  }
  ctx.stroke();

  ctx.strokeStyle = '#0284c7';
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    ctx.arc(14, -15 + i * 10, 5, Math.PI / 2, -Math.PI / 2, false);
  }
  ctx.stroke();

  // Iron core bars
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-3, -24);
  ctx.lineTo(-3, 24);
  ctx.moveTo(3, -24);
  ctx.lineTo(3, 24);
  ctx.stroke();

  void comp;
  void rt;
}

function drawSPST(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt: ComponentRuntime | undefined, physical: boolean) {
  const closed = rt?.contactClosed ?? Boolean(comp.params.closed);
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-16, 0);
  ctx.moveTo(16, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  if (physical) {
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-20, -12, 40, 24, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = closed ? '#10b981' : '#64748b';
    ctx.beginPath();
    ctx.roundRect(closed ? 0 : -14, -7, 14, 14, 3);
    ctx.fill();
  } else {
    // Contact dots
    ctx.fillStyle = PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-16, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(16, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Hinged blade
    ctx.strokeStyle = closed ? '#059669' : '#dc2626';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    if (closed) ctx.lineTo(14, 0);
    else ctx.lineTo(12, -16);
    ctx.stroke();
  }
}

function drawPushButton(ctx: CanvasRenderingContext2D, comp: CircuitComponent) {
  const closed = Boolean(comp.params.closed);
  const isNC = comp.type === 'push_nc';
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-16, 0);
  ctx.moveTo(16, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();
  ctx.strokeStyle = closed ? '#059669' : '#dc2626';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  const y = closed ? (isNC ? 3 : -2) : -12;
  ctx.moveTo(-16, y);
  ctx.lineTo(16, y);
  ctx.moveTo(0, y);
  ctx.lineTo(0, y - 10);
  ctx.moveTo(-8, y - 10);
  ctx.lineTo(8, y - 10);
  ctx.stroke();
}

function drawSPDT(ctx: CanvasRenderingContext2D, comp: CircuitComponent) {
  const pos = comp.params.position ?? 0;
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-16, 0);
  ctx.moveTo(16, -20);
  ctx.lineTo(40, -20);
  ctx.moveTo(16, 20);
  ctx.lineTo(40, 20);
  ctx.stroke();

  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(14, pos === 0 ? -18 : 18);
  ctx.stroke();

  for (const [x, y] of [[-16, 0], [16, -20], [16, 20]]) {
    ctx.fillStyle = PAPER;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawDPST(ctx: CanvasRenderingContext2D, comp: CircuitComponent) {
  const closed = Boolean(comp.params.closed);
  ctx.beginPath();
  ctx.moveTo(-40, -20);
  ctx.lineTo(-16, -20);
  ctx.moveTo(16, -20);
  ctx.lineTo(40, -20);
  ctx.moveTo(-40, 20);
  ctx.lineTo(-16, 20);
  ctx.moveTo(16, 20);
  ctx.lineTo(40, 20);
  ctx.stroke();

  ctx.strokeStyle = closed ? '#059669' : '#dc2626';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-16, -20);
  ctx.lineTo(closed ? 16 : 12, closed ? -20 : -32);
  ctx.moveTo(-16, 20);
  ctx.lineTo(closed ? 16 : 12, closed ? 20 : 8);
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.lineTo(0, 14);
  ctx.stroke();
  ctx.restore();
}

function drawDPDT(ctx: CanvasRenderingContext2D, comp: CircuitComponent) {
  const pos = comp.params.position ?? 0;
  ctx.beginPath();
  ctx.moveTo(-40, -20); ctx.lineTo(-14, -20);
  ctx.moveTo(-40, 20); ctx.lineTo(-14, 20);
  ctx.moveTo(16, -40); ctx.lineTo(40, -40);
  ctx.moveTo(16, -20); ctx.lineTo(40, -20);
  ctx.moveTo(16, 20); ctx.lineTo(40, 20);
  ctx.moveTo(16, 40); ctx.lineTo(40, 40);
  ctx.stroke();
  ctx.strokeStyle = '#059669';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-14, -20); ctx.lineTo(14, pos === 0 ? -38 : -20);
  ctx.moveTo(-14, 20); ctx.lineTo(14, pos === 0 ? 22 : 38);
  ctx.stroke();
}

function drawRelay(ctx: CanvasRenderingContext2D, rt?: ComponentRuntime) {
  const on = Boolean(rt?.coilEnergized);
  ctx.fillStyle = on ? '#eff6ff' : '#f8fafc';
  ctx.strokeStyle = on ? '#0284c7' : INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-28, -28, 56, 56, 5);
  ctx.fill();
  ctx.stroke();

  // Leads
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(-40, -20); ctx.lineTo(-28, -20);
  ctx.moveTo(-40, 20); ctx.lineTo(-28, 20);
  ctx.moveTo(40, -20); ctx.lineTo(22, -20);
  ctx.moveTo(40, 20); ctx.lineTo(22, 20);
  ctx.stroke();

  // Coil rectangle on left
  ctx.fillStyle = on ? '#bfdbfe' : PAPER;
  ctx.strokeStyle = INK;
  ctx.fillRect(-22, -16, 14, 32);
  ctx.strokeRect(-22, -16, 14, 32);

  // Dashed linkage
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = '#64748b';
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(14, 0);
  ctx.stroke();
  ctx.restore();

  // Switch contact on right
  ctx.strokeStyle = on ? '#059669' : '#dc2626';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(22, -20);
  ctx.lineTo(on ? 22 : 10, on ? 20 : 12);
  ctx.stroke();
}

function drawFuse(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt?: ComponentRuntime) {
  const blown = Boolean(rt?.blown || comp.params.blown);
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(-22, 0);
  ctx.moveTo(22, 0);
  ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillStyle = blown ? '#fee2e2' : PAPER;
  ctx.strokeStyle = blown ? '#dc2626' : INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.rect(-22, -8, 44, 16);
  ctx.fill();
  ctx.stroke();

  if (blown) {
    ctx.strokeStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(-5, 0);
    ctx.moveTo(5, 0);
    ctx.lineTo(22, 0);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(22, 0);
    ctx.stroke();
  }
}

function drawMCB(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt?: ComponentRuntime) {
  const closed = rt?.contactClosed ?? Boolean(comp.params.closed ?? true);
  ctx.beginPath();
  ctx.moveTo(-40, 0); ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0); ctx.lineTo(40, 0);
  ctx.stroke();
  ctx.fillStyle = rt?.tripped ? '#fee2e2' : '#f1f5f9';
  ctx.strokeStyle = rt?.tripped ? '#dc2626' : INK;
  ctx.beginPath();
  ctx.roundRect(-24, -15, 48, 30, 4);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = closed ? '#059669' : '#dc2626';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(closed ? 14 : 10, closed ? 0 : -10);
  ctx.stroke();
}

function drawRCD(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt?: ComponentRuntime) {
  const closed = rt?.contactClosed ?? Boolean(comp.params.closed ?? true);
  ctx.fillStyle = rt?.tripped ? '#fee2e2' : '#f8fafc';
  ctx.strokeStyle = rt?.tripped ? '#dc2626' : INK;
  ctx.beginPath();
  ctx.roundRect(-26, -26, 52, 52, 5);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.moveTo(-40, -20); ctx.lineTo(-26, -20);
  ctx.moveTo(26, -20); ctx.lineTo(40, -20);
  ctx.moveTo(-40, 20); ctx.lineTo(-26, 20);
  ctx.moveTo(26, 20); ctx.lineTo(40, 20);
  ctx.stroke();
  ctx.fillStyle = closed ? '#059669' : '#dc2626';
  ctx.font = '700 10px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RCD', 0, -4);
  ctx.font = '600 8px monospace';
  ctx.fillText(closed ? 'ON' : 'TRIP', 0, 9);
}

function drawMeter(ctx: CanvasRenderingContext2D, sym: string, rt: ComponentRuntime | undefined, color: string, rotationDeg = 0) {
  ctx.beginPath();
  ctx.moveTo(-40, 0); ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0); ctx.lineTo(40, 0);
  ctx.stroke();

  ctx.fillStyle = PAPER;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.rotate((-rotationDeg * Math.PI) / 180);
  ctx.fillStyle = color;
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(sym, 0, 0);
  ctx.restore();
  void rt;
}

function drawMultimeter(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt?: ComponentRuntime) {
  ctx.beginPath();
  ctx.moveTo(-40, 0); ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0); ctx.lineTo(40, 0);
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-24, -28, 48, 56, 6);
  ctx.fill();
  ctx.stroke();
  // LCD screen
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-19, -22, 38, 18);
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 8px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const mode = comp.params.meterMode ?? 'V';
  const txt = rt?.meterWarning ? 'ERR' : rt?.meterValue !== undefined && Number.isFinite(rt.meterValue) ? rt.meterValue.toFixed(1) : '0.0';
  ctx.fillText(`${txt}${mode === 'CONT' ? '' : mode}`, 0, -13);
  // Dial
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0, 10, 10, 0, Math.PI * 2);
  ctx.fill();
}

function drawWattmeter(ctx: CanvasRenderingContext2D, rt?: ComponentRuntime, rotationDeg = 0) {
  ctx.beginPath();
  ctx.moveTo(-40, 0); ctx.lineTo(-24, 0);
  ctx.moveTo(24, 0); ctx.lineTo(40, 0);
  ctx.moveTo(0, 24); ctx.lineTo(0, 40);
  ctx.stroke();
  ctx.fillStyle = PAPER;
  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.rotate((-rotationDeg * Math.PI) / 180);
  ctx.fillStyle = '#0f766e';
  ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('W', 0, 0);
  ctx.restore();
  void rt;
}

function drawOutlet(ctx: CanvasRenderingContext2D, isPlug: boolean) {
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.roundRect(-22, -26, 44, 52, 8);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-40, -20); ctx.lineTo(-22, -20);
  ctx.moveTo(-40, 20); ctx.lineTo(-22, 20);
  ctx.moveTo(22, 0); ctx.lineTo(40, 0);
  ctx.stroke();
  ctx.fillStyle = isPlug ? '#0f172a' : '#334155';
  ctx.beginPath();
  ctx.arc(0, -10, 4, 0, Math.PI * 2);
  ctx.arc(0, 10, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(10, -4, 4, 8);
}

function drawJunctionBox(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#f1f5f9';
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.rect(-14, -14, 28, 28);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-20, 0); ctx.lineTo(20, 0);
  ctx.moveTo(0, -20); ctx.lineTo(0, 20);
  ctx.stroke();
}

function drawTerminalBlock(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#475569';
  ctx.beginPath();
  ctx.roundRect(-22, -28, 44, 56, 4);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#92400e';
  ctx.beginPath();
  ctx.moveTo(-40, -20); ctx.lineTo(40, -20);
  ctx.stroke();
  ctx.strokeStyle = '#2563eb';
  ctx.beginPath();
  ctx.moveTo(-40, 20); ctx.lineTo(40, 20);
  ctx.stroke();
}

function drawLogicSource(ctx: CanvasRenderingContext2D, comp: CircuitComponent, rt?: ComponentRuntime) {
  const high = (rt?.logicOut ?? comp.params.logicState ?? 0) === 1;
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(40, 0);
  ctx.stroke();
  ctx.fillStyle = high ? '#10b981' : '#334155';
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.roundRect(-22, -16, 42, 32, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(comp.type === 'logic_clock' ? 'CLK' : high ? '1' : '0', -1, 0);
}

function drawLogicProbe(ctx: CanvasRenderingContext2D, rt?: ComponentRuntime) {
  const high = (rt?.logicOut ?? 0) === 1;
  ctx.beginPath();
  ctx.moveTo(-40, 0); ctx.lineTo(-18, 0);
  ctx.stroke();
  ctx.fillStyle = high ? '#10b981' : '#1e293b';
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 13px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(high ? '1' : '0', 0, 0);
}

function drawGate(ctx: CanvasRenderingContext2D, type: CircuitComponent['type'], rt?: ComponentRuntime) {
  const isNot = type === 'gate_not';
  ctx.beginPath();
  if (isNot) {
    ctx.moveTo(-40, 0); ctx.lineTo(-22, 0);
  } else {
    ctx.moveTo(-40, -20); ctx.lineTo(-22, -20);
    ctx.moveTo(-40, 20); ctx.lineTo(-22, 20);
  }
  ctx.moveTo(22, 0); ctx.lineTo(40, 0);
  ctx.stroke();

  const outHigh = (rt?.logicOut ?? 0) === 1;
  ctx.fillStyle = outHigh ? '#d1fae5' : PAPER;
  ctx.strokeStyle = outHigh ? '#059669' : INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-22, -24, 44, 48, 6);
  ctx.fill();
  ctx.stroke();

  const label =
    type === 'gate_and' ? '&' :
    type === 'gate_or' ? '≥1' :
    type === 'gate_not' ? '1' :
    type === 'gate_nand' ? '&' :
    type === 'gate_nor' ? '≥1' : '=1';
  ctx.fillStyle = INK;
  ctx.font = '700 14px "IBM Plex Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0);

  if (type === 'gate_not' || type === 'gate_nand' || type === 'gate_nor') {
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.arc(24, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
