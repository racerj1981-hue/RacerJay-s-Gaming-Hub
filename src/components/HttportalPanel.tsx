import React, { useRef, useState } from 'react';
import { Code2, Globe, RefreshCw, Send, Sparkles, Terminal, Trash2 } from 'lucide-react';
import {
  buildPreviewSrcDoc,
  BuiltHttpResult,
  createElementCubeMeta,
  createModifierCubeMeta,
  createTextCubeMeta,
  HttpCubeMeta,
} from '../utils/httportal';

export interface ConsoleLogEntry {
  id: number;
  kind: 'cmd' | 'http' | 'info' | 'err';
  text: string;
}

interface HttportalPanelProps {
  built: BuiltHttpResult;
  logs: ConsoleLogEntry[];
  onRunCommand: (raw: string) => void;
  onQuickSpawn: (meta: HttpCubeMeta) => void;
  onTriggerGet: () => void;
  onLoadPreset: (preset: 'starter' | 'card') => void;
  onClearCubes: () => void;
}

const STYLE_PRESETS = [
  'color: #22d3ee',
  'color: #fb923c',
  'color: #fde047',
  'background: #1e293b; padding: 10px; border-radius: 8px',
  'text-align: center; font-size: 32px',
];

export const HttportalPanel: React.FC<HttportalPanelProps> = ({
  built,
  logs,
  onRunCommand,
  onQuickSpawn,
  onTriggerGet,
  onLoadPreset,
  onClearCubes,
}) => {
  const [cmd, setCmd] = useState('');
  const [viewMode, setViewMode] = useState<'preview' | 'raw'>('preview');
  const [styleIdx, setStyleIdx] = useState(0);
  const [textCounter, setTextCounter] = useState(1);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const submitCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmd.trim()) return;
    onRunCommand(cmd);
    setCmd('');
    window.setTimeout(() => {
      logEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 30);
  };

  return (
    <aside
      aria-label="HTTPortal Server and Console"
      className="w-full lg:w-[370px] xl:w-[400px] shrink-0 h-[310px] lg:h-full bg-[#0b1019] border-t lg:border-t-0 lg:border-l border-white/[0.09] flex flex-col overflow-hidden text-xs select-text"
    >
      {/* Top Browser Address Bar */}
      <div className="px-3 py-2 bg-[#0e1522] border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="font-mono-num text-[11px] font-bold text-zinc-100 truncate">
            localhost:3000
          </span>
          <span className="font-mono-num text-[10px] font-bold text-emerald-400 shrink-0">
            200 OK
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onTriggerGet}
            title="Run GET / HTTP/1.1 to re-serialize chamber cubes"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-cyan-400/15 hover:bg-cyan-400/25 text-cyan-300 font-mono-num text-[11px] font-bold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            GET
          </button>
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'preview' ? 'raw' : 'preview'))}
            title={viewMode === 'preview' ? 'Inspect raw HTTP/1.1 response' : 'View rendered webpage'}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 font-semibold text-[11px] transition-colors cursor-pointer"
          >
            <Code2 className="w-3 h-3" />
            {viewMode === 'preview' ? 'HTTP' : 'Page'}
          </button>
        </div>
      </div>

      {/* Rendered Page Preview (strictly sandboxed iframe) OR Raw HTTP/1.1 Wire Output */}
      <div className="flex-1 min-h-[120px] bg-[#0d131f] border-b border-white/[0.08] relative overflow-hidden">
        {viewMode === 'preview' ? (
          <iframe
            title="HTTPortal Live Preview"
            sandbox=""
            srcDoc={buildPreviewSrcDoc(built.html)}
            className="w-full h-full border-0 block bg-[#0d131f]"
          />
        ) : (
          <pre className="w-full h-full p-3 overflow-auto font-mono text-[11px] leading-relaxed text-cyan-100 whitespace-pre-wrap break-words">
            {built.httpResponse}
          </pre>
        )}
      </div>

      {/* Quick Cube Spawner (1-click p2r3/HTTPortal cube dispenser) */}
      <div className="px-3 py-2 bg-[#0d1320] border-b border-white/[0.08] space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-mono-num uppercase tracking-[0.14em] text-zinc-400 font-bold">
            Cube Dispenser ({built.elementCount} DOM · {built.modifierCount} Mod)
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onLoadPreset('starter')}
              className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.14] text-[10px] font-semibold text-zinc-300 cursor-pointer"
            >
              Starter
            </button>
            <button
              type="button"
              onClick={() => onLoadPreset('card')}
              className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.14] text-[10px] font-semibold text-zinc-300 cursor-pointer"
            >
              Card
            </button>
            <button
              type="button"
              onClick={onClearCubes}
              title="Clear all HTTPortal cubes"
              className="p-1 rounded bg-white/[0.05] hover:bg-red-500/20 text-zinc-400 hover:text-red-300 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1">
          {[
            { label: '<H1>', tag: 'H1', closing: false, accent: 'text-red-300 border-red-400/30' },
            { label: '</H1>', tag: 'H1', closing: true, accent: 'text-red-300/80 border-red-400/20' },
            { label: '<P>', tag: 'P', closing: false, accent: 'text-indigo-300 border-indigo-400/30' },
            { label: '</P>', tag: 'P', closing: true, accent: 'text-indigo-300/80 border-indigo-400/20' },
            { label: '<BTN>', tag: 'BUTTON', closing: false, accent: 'text-pink-300 border-pink-400/30' },
            { label: '</BTN>', tag: 'BUTTON', closing: true, accent: 'text-pink-300/80 border-pink-400/20' },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                const meta = createElementCubeMeta(item.tag, item.closing);
                if (meta) onQuickSpawn(meta);
              }}
              className={`px-2 py-1 rounded-md bg-white/[0.04] hover:bg-white/[0.12] border ${item.accent} font-mono text-[10px] font-bold transition-colors cursor-pointer`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              onQuickSpawn(createTextCubeMeta(`Test #${textCounter}!`));
              setTextCounter((n) => n + 1);
            }}
            className="px-2 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.14] border border-zinc-400/30 text-zinc-200 font-mono text-[10px] font-bold transition-colors cursor-pointer"
          >
            +Text
          </button>
          <button
            type="button"
            onClick={() => {
              const nextStyle = STYLE_PRESETS[styleIdx % STYLE_PRESETS.length];
              setStyleIdx((i) => i + 1);
              const meta = createModifierCubeMeta('style', nextStyle);
              if (meta) onQuickSpawn(meta);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/35 text-orange-300 font-mono text-[10px] font-bold transition-colors cursor-pointer"
          >
            <Sparkles className="w-2.5 h-2.5" />
            +Style
          </button>
        </div>
      </div>

      {/* Portal 2 Developer Console */}
      <div className="h-[138px] lg:h-[185px] shrink-0 flex flex-col bg-[#080b11]">
        <div className="px-3 py-1.5 border-b border-white/[0.06] flex items-center justify-between text-[10px] font-mono-num text-zinc-400">
          <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.12em]">
            <Terminal className="w-3 h-3 text-orange-400" />
            Portal 2 Console · p2r3/HTTPortal
          </span>
          <span className="text-zinc-500">-netconport 3000</span>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-1.5 space-y-1 font-mono text-[11px]">
          {logs.map((entry) => (
            <div
              key={entry.id}
              className={`leading-snug whitespace-pre-wrap break-words ${
                entry.kind === 'cmd'
                  ? 'text-orange-300'
                  : entry.kind === 'http'
                  ? 'text-cyan-300'
                  : entry.kind === 'err'
                  ? 'text-red-400'
                  : 'text-zinc-400'
              }`}
            >
              {entry.kind === 'cmd' ? `] ${entry.text}` : entry.text}
            </div>
          ))}
          <div ref={logEndRef} />
        </div>

        <form
          onSubmit={submitCommand}
          className="px-2 py-1.5 border-t border-white/[0.08] flex items-center gap-1.5 bg-[#0b0f18]"
        >
          <span className="font-mono text-orange-400 font-bold text-xs pl-1">]</span>
          <input
            type="text"
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            aria-label="HTTPortal Developer Console Command"
            placeholder='script newElement(H1) or GET'
            className="flex-1 min-w-0 bg-transparent text-zinc-100 placeholder:text-zinc-500 font-mono text-[11px] focus:outline-none"
          />
          <button
            type="submit"
            aria-label="Run console command"
            className="p-1.5 rounded-md bg-cyan-400/20 hover:bg-cyan-400/35 text-cyan-300 transition-colors cursor-pointer"
          >
            <Send className="w-3 h-3" />
          </button>
        </form>
      </div>
    </aside>
  );
};
