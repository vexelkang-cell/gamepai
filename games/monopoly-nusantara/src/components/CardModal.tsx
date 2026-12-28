import React from 'react';
import {
  AlertTriangle,
  Briefcase,
  Compass,
  Gift,
  HeartPulse,
  Home,
  Landmark,
  Plane,
  Shield,
  Ship,
  Sparkles,
  Train,
  Users,
  Wallet,
} from 'lucide-react';
import type { CardDef } from '../game/types';

interface Props {
  card: CardDef;
  isHumanTurn: boolean;
  onConfirm: () => void;
}

function CardIcon({ iconKey, color }: { iconKey: CardDef['iconKey']; color: string }) {
  const cls = 'w-11 h-11';
  switch (iconKey) {
    case 'rupee':
      return <Wallet className={cls} style={{ color }} />;
    case 'train':
      return <Train className={cls} style={{ color }} />;
    case 'plane':
      return <Plane className={cls} style={{ color }} />;
    case 'ship':
      return <Ship className={cls} style={{ color }} />;
    case 'home':
      return <Home className={cls} style={{ color }} />;
    case 'shield':
      return <Shield className={cls} style={{ color }} />;
    case 'alert':
      return <AlertTriangle className={cls} style={{ color }} />;
    case 'gift':
      return <Gift className={cls} style={{ color }} />;
    case 'hospital':
      return <HeartPulse className={cls} style={{ color }} />;
    case 'briefcase':
      return <Briefcase className={cls} style={{ color }} />;
    case 'landmark':
      return <Landmark className={cls} style={{ color }} />;
    case 'users':
      return <Users className={cls} style={{ color }} />;
    case 'compass':
      return <Compass className={cls} style={{ color }} />;
    default:
      return <Sparkles className={cls} style={{ color }} />;
  }
}

export const CardModal: React.FC<Props> = ({ card, isHumanTurn, onConfirm }) => {
  const isChance = card.deck === 'chance';
  const accent = isChance ? '#c9922c' : '#0f766e';
  const bgHeader = isChance ? '#f6e7c1' : '#d5ece9';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div
        className="w-full max-w-sm rounded-2xl border-2 bg-[#fbf8f1] shadow-2xl overflow-hidden animate-card-reveal"
        style={{ borderColor: accent }}
      >
        <div
          className="px-5 py-3 text-center font-bold tracking-widest text-xs uppercase batik-frame"
          style={{ backgroundColor: bgHeader, color: '#1f2421' }}
        >
          {isChance ? 'Kartu Kesempatan Nusantara' : 'Kartu Dana Umum Nusantara'}
        </div>

        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div
            className="w-20 h-20 rounded-2xl flex items-center justify-center border-2 shadow-inner"
            style={{ backgroundColor: bgHeader, borderColor: `${accent}66` }}
          >
            <CardIcon iconKey={card.iconKey} color={accent} />
          </div>

          <h3 className="font-display font-bold text-2xl text-[#1f2421] leading-tight">
            {card.title}
          </h3>
          <p className="text-sm text-[#4e554e] leading-relaxed">{card.description}</p>

          <button
            type="button"
            disabled={!isHumanTurn}
            onClick={onConfirm}
            className="w-full py-3 rounded-xl font-bold text-sm text-white transition-colors cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: accent }}
          >
            {isHumanTurn ? 'Terapkan Kartu' : 'AI Memproses Kartu...'}
          </button>
        </div>
      </div>
    </div>
  );
};
