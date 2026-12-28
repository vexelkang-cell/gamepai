import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Info, XCircle } from 'lucide-react';
import { ValidationIssue } from '../sim/types';

interface ValidationBarProps {
  issues: ValidationIssue[];
  onFocusComponent: (compId?: string) => void;
}

export function ValidationBar({ issues, onFocusComponent }: ValidationBarProps) {
  const [expanded, setExpanded] = useState(false);

  if (issues.length === 0) return null;

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const top = errors[0] ?? warnings[0] ?? issues[0];

  const tone =
    top.severity === 'error'
      ? 'bg-rose-950/92 border-rose-500/50 text-rose-100'
      : top.severity === 'warning'
        ? 'bg-amber-950/92 border-amber-500/50 text-amber-100'
        : 'bg-slate-900/90 border-sky-500/40 text-slate-200';

  return (
    <div className="fixed top-[52px] left-2 right-2 md:left-3 md:right-auto md:max-w-md z-25 pointer-events-auto">
      <div className={`border backdrop-blur-md rounded-lg shadow-lg overflow-hidden ${tone}`}>
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
          <button
            type="button"
            onClick={() => onFocusComponent(top.componentId)}
            className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
          >
            {top.severity === 'error' ? (
              <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            ) : top.severity === 'warning' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            )}
            <span className="text-[11px] font-medium truncate">{top.title}</span>
          </button>
          {issues.length > 1 && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              className="text-[10px] font-mono opacity-80 hover:opacity-100 flex items-center gap-0.5 shrink-0 cursor-pointer"
            >
              <span>+{issues.length - 1}</span>
              {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
        </div>
        {expanded && (
          <div className="border-t border-white/10 max-h-40 overflow-y-auto lab-scroll divide-y divide-white/10">
            {issues.map((iss) => (
              <button
                key={iss.id}
                type="button"
                onClick={() => onFocusComponent(iss.componentId)}
                className="w-full text-left px-2.5 py-1.5 hover:bg-white/5 cursor-pointer"
              >
                <div className="text-[11px] font-semibold">{iss.title}</div>
                <div className="text-[10px] opacity-80 leading-snug">{iss.message}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
