import { ComponentType } from '../sim/types';

export function ComponentIcon({ type, className = 'w-8 h-6' }: { type: ComponentType; className?: string }) {
  const stroke = 'currentColor';
  switch (type) {
    case 'battery_1_5v':
    case 'battery_3v':
    case 'battery_9v':
    case 'battery_12v':
    case 'battery_24v':
    case 'battery_48v':
    case 'battery_pack':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="2">
          <path d="M2 12h11M23 12h11" />
          <path d="M13 4v16" strokeWidth="2" />
          <path d="M17 8v8" strokeWidth="3.2" />
          <path d="M21 4v16" strokeWidth="2" />
          <path d="M23 8v8" strokeWidth="2.5" opacity="0.6" />
        </svg>
      );
    case 'dc_supply':
    case 'dc_adj_supply':
    case 'solar_panel':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <circle cx="18" cy="12" r="9" />
          <path d="M2 12h7M27 12h7" />
          <text x="18" y="15" textAnchor="middle" fontSize="8" fill={stroke} stroke="none" fontFamily="monospace">DC</text>
        </svg>
      );
    case 'ac_source':
    case 'ac_supply_220v':
    case 'ac_supply_110v':
    case 'ac_supply_24v':
    case 'ac_supply_12v':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <circle cx="18" cy="12" r="9" />
          <path d="M2 12h7M27 12h7" />
          <path d="M12 12c2-5 4-5 6 0s4 5 6 0" stroke="#f59e0b" />
        </svg>
      );
    case 'ground':
    case 'pe_ground':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={type === 'pe_ground' ? '#22c55e' : stroke} strokeWidth="2">
          <path d="M18 3v10M9 13h18M12 17h12M15 21h6" />
        </svg>
      );
    case 'resistor':
    case 'var_resistor':
    case 'potentiometer':
    case 'ldr':
    case 'thermistor':
    case 'resistor_network':
    case 'load_resistor':
    case 'heater':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <path d="M2 12h6M28 12h6" />
          <rect x="8" y="7" width="20" height="10" rx="1" />
          {(type === 'var_resistor' || type === 'potentiometer') && <path d="M11 20L25 4M21 4h4v4" stroke="#38bdf8" strokeWidth="1.5" />}
        </svg>
      );
    case 'lamp_incandescent':
    case 'lamp_led':
    case 'lamp_neon':
    case 'lamp_indicator':
    case 'house_lamp':
    case 'lamp_holder':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <path d="M2 12h7M27 12h7" />
          <circle cx="18" cy="12" r="9" />
          <path d="M12 6l12 12M24 6L12 18" stroke="#facc15" />
        </svg>
      );
    case 'diode':
    case 'led':
    case 'zener':
    case 'schottky':
    case 'photodiode':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <path d="M2 12h11M23 12h11" />
          <polygon points="13,6 13,18 23,12" fill={type === 'led' ? '#ef4444' : 'none'} />
          <path d="M23 6v12" />
          {type === 'led' && <path d="M20 4l4-3M24 6l4-3" stroke="#facc15" strokeWidth="1.3" />}
        </svg>
      );
    case 'bridge_rectifier':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <polygon points="18,3 30,12 18,21 6,12" />
          <path d="M2 12h4M30 12h4" />
        </svg>
      );
    case 'cap_ceramic':
    case 'cap_electrolytic':
    case 'cap_film':
    case 'cap_variable':
    case 'supercap':
    case 'ac_cap':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="2">
          <path d="M2 12h13M21 12h13" />
          <path d="M15 4v16" />
          {type === 'cap_electrolytic' || type === 'supercap' ? (
            <path d="M22 4c-3 5-3 11 0 16" />
          ) : (
            <path d="M21 4v16" />
          )}
        </svg>
      );
    case 'inductor':
    case 'coil':
    case 'var_inductor':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <path d="M2 14h4a3 3 0 0 1 6 0 3 3 0 0 1 6 0 3 3 0 0 1 6 0 3 3 0 0 1 6 0h4" />
        </svg>
      );
    case 'transformer':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <path d="M12 4a3 3 0 0 1 0 6 3 3 0 0 1 0 6 3 3 0 0 1 0 4" />
          <path d="M24 4a3 3 0 0 0 0 6 3 3 0 0 0 0 6 3 3 0 0 0 0 4" />
          <path d="M17 4v16M19 4v16" />
        </svg>
      );
    case 'spst':
    case 'spdt':
    case 'dpst':
    case 'dpdt':
    case 'push_no':
    case 'push_nc':
    case 'toggle_switch':
    case 'wall_switch':
    case 'limit_switch':
    case 'thermal_switch':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="2">
          <path d="M2 15h8M26 15h8" />
          <circle cx="11" cy="15" r="2" />
          <circle cx="25" cy="15" r="2" />
          <path d="M12 14L24 6" stroke="#38bdf8" />
        </svg>
      );
    case 'fuse':
    case 'fuse_box':
    case 'mcb':
    case 'rcd':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <path d="M2 12h32" />
          <rect x="8" y="7" width="20" height="10" rx="1" />
        </svg>
      );
    case 'dc_motor':
    case 'ac_motor':
    case 'fan_motor':
    case 'fan_load':
    case 'stepper_motor':
    case 'generator':
    case 'dynamo':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <circle cx="18" cy="12" r="9" />
          <path d="M2 12h7M27 12h7" />
          <text x="18" y="15.5" textAnchor="middle" fontSize="9" fill={stroke} stroke="none" fontWeight="bold">
            {type === 'generator' || type === 'dynamo' ? 'G' : 'M'}
          </text>
        </svg>
      );
    case 'voltmeter':
    case 'ammeter':
    case 'ohmmeter':
    case 'multimeter':
    case 'wattmeter':
    case 'freq_meter':
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <circle cx="18" cy="12" r="9" />
          <text x="18" y="15.5" textAnchor="middle" fontSize="8.5" fill="#38bdf8" stroke="none" fontWeight="bold">
            {type === 'voltmeter' ? 'V' : type === 'ammeter' ? 'A' : type === 'ohmmeter' ? 'Ω' : type === 'wattmeter' ? 'W' : type === 'freq_meter' ? 'Hz' : 'D'}
          </text>
        </svg>
      );
    case 'junction':
      return (
        <svg viewBox="0 0 36 24" className={className}>
          <line x1="4" y1="12" x2="32" y2="12" stroke={stroke} strokeWidth="2" />
          <line x1="18" y1="2" x2="18" y2="22" stroke={stroke} strokeWidth="2" />
          <circle cx="18" cy="12" r="4" fill="#38bdf8" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 24" className={className} fill="none" stroke={stroke} strokeWidth="1.8">
          <rect x="8" y="4" width="20" height="16" rx="2" />
          <path d="M2 12h6M28 12h6" />
        </svg>
      );
  }
}
