import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, RotateCcw } from 'lucide-react';
import { soundFx } from '../utils/sound';
import { formatPanicKeyBadge } from '../utils/timerUtils';
import {
  appendCalculatorToken,
  evaluateCalculatorExpression,
  formatCalculatorNumber,
} from '../utils/calculatorLogic';

interface StudyCalculatorProps {
  disguiseMode?: boolean;
  panicKey?: string;
  onExitDisguise?: () => void;
}

const DISGUISE_SEED_HISTORY = [
  { expr: '9.81 × 4.5', res: '44.145' },
  { expr: '(18 + 24) ÷ 6', res: '7' },
];

export const StudyCalculator: React.FC<StudyCalculatorProps> = ({
  disguiseMode = false,
  panicKey = '`',
  onExitDisguise,
}) => {
  const [display, setDisplay] = useState('0');
  const [lastExpr, setLastExpr] = useState<string>('');
  const [history, setHistory] = useState<Array<{ expr: string; res: string }>>(() =>
    disguiseMode ? DISGUISE_SEED_HISTORY : []
  );
  const justEvaluatedRef = useRef(false);
  const displayRef = useRef(display);
  displayRef.current = display;

  const playCalcTap = useCallback(() => {
    if (!disguiseMode) soundFx.uiClick();
  }, [disguiseMode]);

  const append = useCallback(
    (val: string) => {
      playCalcTap();
      setDisplay((prev) => {
        const wasEvaluated = justEvaluatedRef.current;
        justEvaluatedRef.current = false;
        return appendCalculatorToken(prev, val, wasEvaluated);
      });
    },
    [playCalcTap]
  );

  const applyUnary = (op: 'sqrt' | 'sq' | 'sin' | 'cos') => {
    playCalcTap();
    const evaluated = evaluateCalculatorExpression(display);
    const num = Number(evaluated);
    if (evaluated === 'Error' || !Number.isFinite(num) || (op === 'sqrt' && num < 0)) {
      justEvaluatedRef.current = false;
      setDisplay('Error');
      return;
    }
    let out = num;
    if (op === 'sqrt') out = Math.sqrt(num);
    if (op === 'sq') out = num * num;
    if (op === 'sin') out = Math.sin((num * Math.PI) / 180);
    if (op === 'cos') out = Math.cos((num * Math.PI) / 180);
    if (!Number.isFinite(out)) {
      justEvaluatedRef.current = false;
      setDisplay('Error');
      return;
    }
    const formatted = formatCalculatorNumber(out);
    const exprLabel = `${op}(${display})`;
    setLastExpr(exprLabel);
    setHistory((h) => [{ expr: exprLabel, res: formatted }, ...h].slice(0, 8));
    setDisplay(formatted);
    justEvaluatedRef.current = true;
  };

  const evaluate = useCallback(() => {
    if (!disguiseMode) soundFx.uiNav();
    const curr = displayRef.current;
    const res = evaluateCalculatorExpression(curr);
    setDisplay(res);
    if (res !== 'Error') {
      setLastExpr(curr);
      setHistory((h) => [{ expr: curr, res }, ...h].slice(0, 8));
      justEvaluatedRef.current = true;
    } else {
      justEvaluatedRef.current = false;
    }
  }, [disguiseMode]);

  const backspace = useCallback(() => {
    playCalcTap();
    justEvaluatedRef.current = false;
    setDisplay((prev) => (prev.length <= 1 || prev === 'Error' ? '0' : prev.slice(0, -1)));
  }, [playCalcTap]);

  const clearDisplay = useCallback(() => {
    if (!disguiseMode) soundFx.uiReset();
    justEvaluatedRef.current = false;
    setDisplay('0');
    setLastExpr('');
  }, [disguiseMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === panicKey || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!disguiseMode && document.querySelector('[role="dialog"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        !disguiseMode &&
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (/^[0-9.()^+-]$/.test(e.key)) {
        e.preventDefault();
        append(e.key);
      } else if (e.key === '*') {
        e.preventDefault();
        append('×');
      } else if (e.key === '/') {
        e.preventDefault();
        append('÷');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        evaluate();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        clearDisplay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disguiseMode, panicKey, append, evaluate, backspace, clearDisplay]);

  const buttons = [
    ['(', ')', '^', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '-'],
    ['1', '2', '3', '+'],
    ['0', '.', 'π', '='],
  ];

  const shellClass = disguiseMode
    ? 'fixed inset-0 z-50 bg-slate-50 text-slate-900 flex flex-col'
    : 'w-full';

  return (
    <div className={shellClass} data-testid={disguiseMode ? 'stealth-disguise' : 'study-calculator'}>
      {disguiseMode && (
        <header className="h-14 px-6 bg-white border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded bg-emerald-700 text-white font-bold text-xs flex items-center justify-center">
              fx
            </span>
            <span className="font-semibold text-slate-800 text-sm">
              Desmos · Scientific Calculator Workspace
            </span>
          </div>
          {onExitDisguise && (
            <button
              type="button"
              onClick={onExitDisguise}
              className="px-3 py-1.5 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer"
            >
              Return ({formatPanicKeyBadge(panicKey)})
            </button>
          )}
        </header>
      )}

      <div
        className={`grid grid-cols-1 lg:grid-cols-12 gap-5 ${
          disguiseMode ? 'max-w-4xl w-full mx-auto p-6 sm:p-10' : ''
        }`}
      >
        <div
          className={`relative overflow-hidden lg:col-span-7 rounded-3xl p-5 sm:p-6 space-y-4 ${
            disguiseMode
              ? 'bg-white border border-slate-200 shadow-sm'
              : 'hub-card-glass'
          }`}
        >
          {!disguiseMode && (
            <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 pointer-events-none" />
          )}
          {/* Recessed OLED Output Screen */}
          <div
            className={`rounded-2xl px-5 py-4 text-right font-mono-num overflow-x-auto ${
              disguiseMode
                ? 'bg-slate-100 text-slate-900 border border-slate-200'
                : 'hub-recessed-well text-white shadow-[inset_0_4px_20px_rgba(0,0,0,0.96),0_1px_0_rgba(255,255,255,0.05)]'
            }`}
          >
            <div
              className={`text-xs min-h-[18px] truncate ${
                disguiseMode ? 'text-slate-400' : 'text-zinc-500'
              }`}
            >
              {lastExpr ? `${lastExpr} =` : 'DEG · Scientific'}
            </div>
            <div
              className="text-3xl sm:text-4xl font-bold tracking-tight mt-0.5"
              data-testid="calc-display"
            >
              {display}
            </div>
          </div>

          {/* Scientific Function Row */}
          <div className="grid grid-cols-6 gap-2">
            {[
              { label: '√x', action: () => applyUnary('sqrt') },
              { label: 'x²', action: () => applyUnary('sq') },
              { label: 'sin', action: () => applyUnary('sin') },
              { label: 'cos', action: () => applyUnary('cos') },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.action}
                className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                  disguiseMode
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors'
                    : 'hub-calc-key-op text-[var(--hub-accent-bright)] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={backspace}
              aria-label="Backspace"
              className={`py-2.5 rounded-xl flex items-center justify-center cursor-pointer ${
                disguiseMode
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  : 'hub-calc-key text-zinc-200 hover:text-white'
              }`}
            >
              <Delete className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={clearDisplay}
              aria-label="Clear calculator"
              className={`py-2.5 rounded-xl flex items-center justify-center text-xs font-bold cursor-pointer ${
                disguiseMode
                  ? 'bg-rose-50 hover:bg-rose-100 text-rose-700'
                  : 'bg-gradient-to-b from-[#7f1d1d] to-[#450a0a] hover:from-[#dc2626] hover:to-[#991b1b] text-red-100 border border-red-500/40 border-b-[3px] border-b-red-950 transition-all active:translate-y-[1.5px]'
              }`}
            >
              AC
            </button>
          </div>

          {/* Tactile Keypad */}
          <div className="grid grid-cols-4 gap-2.5">
            {buttons.flat().map((btn) => {
              const isEquals = btn === '=';
              const isOp = ['÷', '×', '-', '+', '(', ')', '^'].includes(btn);
              return (
                <button
                  key={btn}
                  type="button"
                  onClick={() => (isEquals ? evaluate() : append(btn))}
                  className={`py-3.5 rounded-xl font-mono-num text-lg font-bold cursor-pointer ${
                    isEquals
                      ? disguiseMode
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white transition-colors'
                        : 'hub-crimson-cta'
                      : isOp
                      ? disguiseMode
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-900 transition-colors'
                        : 'hub-calc-key-op text-[var(--hub-accent-bright)] hover:text-white'
                      : disguiseMode
                      ? 'bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 transition-colors'
                      : 'hub-calc-key text-white'
                  }`}
                >
                  {btn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Calculation Tape */}
        <div
          className={`relative overflow-hidden lg:col-span-5 rounded-3xl p-5 sm:p-6 flex flex-col justify-between ${
            disguiseMode
              ? 'bg-white border border-slate-200 shadow-sm'
              : 'hub-card-glass'
          }`}
        >
          {!disguiseMode && (
            <div aria-hidden="true" className="hub-specular-line absolute inset-x-0 top-0 pointer-events-none" />
          )}
          <div className="space-y-3.5">
            <div
              className={`flex items-center justify-between pb-3 border-b ${
                disguiseMode ? 'border-slate-200' : 'border-white/[0.07]'
              }`}
            >
              <div>
                <h3 className={`font-display text-base font-bold ${disguiseMode ? 'text-slate-900' : 'text-white'}`}>
                  Calculation Tape
                </h3>
                <p className={`text-xs ${disguiseMode ? 'text-slate-400' : 'text-zinc-500'}`}>
                  Click any entry to reuse its result
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!disguiseMode) soundFx.uiReset();
                  setHistory([]);
                }}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  disguiseMode ? 'text-slate-500 hover:text-slate-800' : 'text-zinc-400 hover:text-[var(--hub-accent-bright)]'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear
              </button>
            </div>
            <div className="space-y-2">
              {history.length === 0 ? (
                <p className="text-xs text-zinc-500 py-8 text-center">No saved calculations yet.</p>
              ) : (
                history.map((item, idx) => (
                  <button
                    key={`${item.expr}-${idx}`}
                    type="button"
                    onClick={() => {
                      playCalcTap();
                      justEvaluatedRef.current = true;
                      setDisplay(item.res);
                      setLastExpr(item.expr);
                    }}
                    className={`w-full text-left rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono-num transition-all cursor-pointer ${
                      disguiseMode
                        ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200'
                        : 'bg-white/[0.03] hover:bg-white/[0.07] text-zinc-300 border border-white/[0.06] hover:border-[var(--hub-accent-border)]'
                    }`}
                  >
                    <span className="truncate">{item.expr}</span>
                    <strong className={disguiseMode ? 'text-emerald-700 shrink-0' : 'text-[var(--hub-accent-bright)] shrink-0'}>
                      = {item.res}
                    </strong>
                  </button>
                ))
              )}
            </div>
          </div>
          <p className={`text-[11px] pt-4 mt-4 border-t ${disguiseMode ? 'border-slate-100 text-slate-400' : 'border-white/[0.06] text-zinc-500'}`}>
            100% offline scientific computation · Keyboard supported · Angles in degrees
          </p>
        </div>
      </div>
    </div>
  );
};
