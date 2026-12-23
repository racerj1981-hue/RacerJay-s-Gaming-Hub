/**
 * Browser port of p2r3/HTTPortal (https://github.com/p2r3/HTTPortal)
 * Turns physical Portal 2 Weighted Storage Cubes into an HTTP/1.1 HTML builder.
 *
 * Supports authentic p2r3/HTTPortal VScript commands:
 *   - script newElement(H1)            -> opening HTML tag cube
 *   - script newElement(-H1)           -> closing HTML tag cube
 *   - script newElement("Hello!")      -> plaintext node cube
 *   - script newModifier("style", "color: red") -> stackable attribute/style modifier cube
 *   - GET                              -> serializes chamber cubes into HTTP/1.1 200 OK response
 */

export type HttpCubeKind = 'element' | 'text' | 'modifier';

export interface HttpCubeMeta {
  kind: HttpCubeKind;
  /** Uppercase HTML tag name for kind === 'element' (e.g. 'H1', 'P', 'DIV') */
  tag?: string;
  /** True for closing tags like -H1 -> </H1> */
  closing?: boolean;
  /** Plaintext content for kind === 'text' */
  text?: string;
  /** Attribute name for kind === 'modifier' (e.g. 'style', 'class') */
  modifierName?: string;
  /** Attribute value for kind === 'modifier' (e.g. 'color: #22d3ee') */
  modifierValue?: string;
  /** RGB fill color from p2r3/HTTPortal domtypes.nut */
  color: string;
  /** Floating ent_messages label rendered on/above cube */
  label: string;
}

export interface SpatialHttpCube {
  id: string;
  x: number;
  y: number;
  size: number;
  held?: boolean;
  httpMeta?: HttpCubeMeta;
}

/**
 * Authentic DOM_COLORS RGB mapping ported from p2r3/HTTPortal scripts/vscripts/domtypes.nut.
 */
export const HTTPORTAL_DOM_COLORS: Record<string, string> = {
  A: 'rgb(0, 102, 255)',
  ABBR: 'rgb(102, 204, 255)',
  ADDRESS: 'rgb(153, 102, 204)',
  ARTICLE: 'rgb(255, 102, 102)',
  ASIDE: 'rgb(255, 153, 51)',
  B: 'rgb(255, 51, 51)',
  BLOCKQUOTE: 'rgb(204, 102, 255)',
  BODY: 'rgb(51, 153, 51)',
  BR: 'rgb(204, 204, 204)',
  BUTTON: 'rgb(255, 153, 204)',
  CANVAS: 'rgb(255, 102, 255)',
  CAPTION: 'rgb(102, 255, 153)',
  CITE: 'rgb(153, 51, 255)',
  CODE: 'rgb(51, 204, 255)',
  DEL: 'rgb(255, 102, 153)',
  DETAILS: 'rgb(102, 153, 255)',
  DIALOG: 'rgb(255, 51, 153)',
  DIV: 'rgb(153, 204, 255)',
  EM: 'rgb(204, 255, 51)',
  FIELDSET: 'rgb(255, 204, 153)',
  FIGURE: 'rgb(255, 102, 102)',
  FOOTER: 'rgb(102, 102, 255)',
  FORM: 'rgb(255, 255, 102)',
  H1: 'rgb(255, 56, 56)',
  H2: 'rgb(220, 48, 48)',
  H3: 'rgb(185, 42, 42)',
  H4: 'rgb(150, 38, 38)',
  H5: 'rgb(120, 32, 32)',
  H6: 'rgb(96, 96, 112)',
  HEAD: 'rgb(153, 255, 153)',
  HEADER: 'rgb(102, 255, 102)',
  HR: 'rgb(102, 102, 102)',
  HTML: 'rgb(51, 102, 51)',
  I: 'rgb(153, 51, 153)',
  IMG: 'rgb(0, 204, 204)',
  INPUT: 'rgb(255, 255, 0)',
  INS: 'rgb(102, 255, 204)',
  KBD: 'rgb(255, 153, 51)',
  LABEL: 'rgb(255, 102, 51)',
  LI: 'rgb(51, 153, 102)',
  MAIN: 'rgb(255, 153, 0)',
  MARK: 'rgb(255, 255, 153)',
  MARQUEE: 'rgb(56, 189, 248)',
  METER: 'rgb(102, 255, 51)',
  NAV: 'rgb(0, 102, 255)',
  OL: 'rgb(102, 153, 51)',
  P: 'rgb(102, 102, 255)',
  PRE: 'rgb(88, 88, 196)',
  PROGRESS: 'rgb(51, 255, 153)',
  Q: 'rgb(255, 51, 204)',
  S: 'rgb(255, 102, 153)',
  SECTION: 'rgb(0, 204, 51)',
  SMALL: 'rgb(153, 204, 255)',
  SPAN: 'rgb(255, 0, 255)',
  STRONG: 'rgb(204, 0, 204)',
  STYLE: 'rgb(255, 102, 204)',
  SUB: 'rgb(102, 153, 255)',
  SUMMARY: 'rgb(255, 153, 102)',
  SUP: 'rgb(102, 204, 255)',
  TABLE: 'rgb(153, 102, 51)',
  TD: 'rgb(204, 153, 102)',
  TH: 'rgb(120, 120, 60)',
  TITLE: 'rgb(51, 102, 153)',
  TR: 'rgb(153, 51, 0)',
  U: 'rgb(204, 102, 255)',
  UL: 'rgb(51, 102, 102)',
};

const VOID_TAGS = new Set(['BR', 'HR', 'IMG', 'INPUT', 'META', 'LINK', 'AREA', 'BASE', 'COL', 'SOURCE', 'TRACK', 'WBR']);
const BLOCKED_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED']);

export function createElementCubeMeta(rawTag: string, closing = false): HttpCubeMeta | null {
  const tag = rawTag.trim().toUpperCase();
  if (!tag || !HTTPORTAL_DOM_COLORS[tag] || BLOCKED_TAGS.has(tag)) {
    return null;
  }
  return {
    kind: 'element',
    tag,
    closing,
    color: HTTPORTAL_DOM_COLORS[tag],
    label: `<${closing ? '/' : ''}${tag}>`,
  };
}

export function createTextCubeMeta(text: string): HttpCubeMeta {
  const clean = text.slice(0, 140);
  return {
    kind: 'text',
    text: clean,
    color: 'rgb(120, 120, 120)',
    label: clean.length > 18 ? `"${clean.slice(0, 16)}…"` : `"${clean}"`,
  };
}

export function createModifierCubeMeta(name: string, value: string): HttpCubeMeta | null {
  const cleanName = name.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!cleanName || cleanName.startsWith('on') || cleanName === 'srcdoc') {
    return null;
  }
  const cleanValue = value.trim().slice(0, 160);
  return {
    kind: 'modifier',
    modifierName: cleanName,
    modifierValue: cleanValue,
    color: 'rgb(80, 80, 80)',
    label: `${cleanName}=${cleanValue.length > 14 ? `${cleanValue.slice(0, 12)}…` : cleanValue}`,
  };
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttrValue(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface BuiltHttpResult {
  html: string;
  httpResponse: string;
  contentLength: number;
  elementCount: number;
  modifierCount: number;
  attachments: Array<{ modifierId: string; targetId: string }>;
}

/**
 * Compiles physical cubes in the chamber into an HTML document & HTTP/1.1 response,
 * faithfully matching p2r3/HTTPortal's buildHTTP() spatial sorting and stacked modifier rules.
 *
 * - Element & text cubes are ordered top-to-bottom (row tolerance = 28px), then left-to-right (+X).
 * - Modifier cubes attach to the nearest element cube directly underneath them (|dx| <= 34px, modifier.y < target.y),
 *   and multiple stacked modifiers with the same key (like `style`) concatenate with `;`.
 */
export function buildHttpFromCubes(cubes: SpatialHttpCube[]): BuiltHttpResult {
  const domNodes: Array<{
    cube: SpatialHttpCube;
    meta: HttpCubeMeta;
    modifiers: Record<string, string>;
  }> = [];

  const modifierCubes: Array<{ cube: SpatialHttpCube; meta: HttpCubeMeta }> = [];

  for (const cube of cubes) {
    if (!cube.httpMeta) continue;
    if (cube.httpMeta.kind === 'modifier') {
      modifierCubes.push({ cube, meta: cube.httpMeta });
    } else {
      domNodes.push({ cube, meta: cube.httpMeta, modifiers: {} });
    }
  }

  // Sort modifiers bottom-to-top so stacked style cubes merge in deterministic physical stack order
  modifierCubes.sort((a, b) => b.cube.y - a.cube.y);

  const attachments: Array<{ modifierId: string; targetId: string }> = [];
  for (const mod of modifierCubes) {
    const key = mod.meta.modifierName;
    const val = mod.meta.modifierValue ?? '';
    if (!key) continue;

    // Find closest element cube directly beneath this modifier cube (like HTTPortal's 18-unit stack rule)
    let bestTarget: (typeof domNodes)[number] | null = null;
    let bestDistY = Infinity;
    for (const node of domNodes) {
      if (node.meta.kind !== 'element' || node.meta.closing) continue;
      const dx = Math.abs(node.cube.x - mod.cube.x);
      const dy = node.cube.y - mod.cube.y; // positive means target is below modifier
      if (dx <= 34 && dy > 4 && dy < 160 && dy < bestDistY) {
        bestDistY = dy;
        bestTarget = node;
      }
    }

    if (bestTarget) {
      attachments.push({ modifierId: mod.cube.id, targetId: bestTarget.cube.id });
      if (!(key in bestTarget.modifiers)) {
        bestTarget.modifiers[key] = val;
      } else {
        bestTarget.modifiers[key] = `${bestTarget.modifiers[key]}; ${val}`;
      }
    }
  }

  // Sort DOM cubes top-to-bottom (28px row tolerance for human placement), then left-to-right
  const ROW_TOLERANCE = 28;
  domNodes.sort((a, b) => {
    if (Math.abs(a.cube.y - b.cube.y) > ROW_TOLERANCE) {
      return a.cube.y - b.cube.y;
    }
    return a.cube.x - b.cube.x;
  });

  const parts: string[] = [];
  for (const node of domNodes) {
    if (node.meta.kind === 'text') {
      parts.push(escapeHtmlText(node.meta.text ?? ''));
    } else if (node.meta.kind === 'element' && node.meta.tag) {
      const tagLower = node.meta.tag.toLowerCase();
      if (node.meta.closing) {
        if (!VOID_TAGS.has(node.meta.tag)) {
          parts.push(`</${tagLower}>`);
        }
      } else {
        const attrPairs = Object.entries(node.modifiers)
          .map(([k, v]) => `${k}="${escapeAttrValue(v)}"`)
          .join(' ');
        parts.push(attrPairs ? `<${tagLower} ${attrPairs}>` : `<${tagLower}>`);
      }
    }
  }

  const html = parts.join('');
  const httpResponse = formatHttpResponse(html);
  const contentLength = new TextEncoder().encode(html).length;

  return {
    html,
    httpResponse,
    contentLength,
    elementCount: domNodes.length,
    modifierCount: modifierCubes.length,
    attachments,
  };
}

/**
 * Formats an authentic HTTP/1.1 200 OK wire response matching p2r3/HTTPortal's sendHTTP().
 */
export function formatHttpResponse(html: string): string {
  const bytes = new TextEncoder().encode(html).length;
  return [
    'HTTP/1.1 200 OK',
    'Server: Portal 2 (HTTPortal)',
    'Content-Type: text/html; charset=utf-8',
    `Content-Length: ${bytes}`,
    '',
    html,
  ].join('\r\n');
}

/**
 * Wraps the user's cube-built HTML fragment inside a clean sandboxed HTML document for preview rendering.
 */
export function buildPreviewSrcDoc(htmlFragment: string): string {
  const bodyContent =
    htmlFragment.trim().length > 0
      ? htmlFragment
      : '<p style="color:#64748b;font-style:italic;">Chamber has no HTML cubes yet. Spawn cubes or run script newElement(H1).</p>';
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 16px;
    font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    background: #0d131f;
    color: #e2e8f0;
    line-height: 1.5;
    word-break: break-word;
  }
  h1, h2, h3 { margin-top: 0; line-height: 1.2; }
  button {
    background: #22d3ee;
    color: #082f49;
    border: 0;
    padding: 6px 12px;
    border-radius: 6px;
    font-weight: 700;
    cursor: pointer;
  }
  a { color: #38bdf8; }
  code, pre {
    background: rgba(15, 23, 42, 0.8);
    padding: 2px 6px;
    border-radius: 4px;
    font-family: ui-monospace, SFMono-Regular, monospace;
  }
</style>
</head>
<body>${bodyContent}</body>
</html>`;
}

export type HttportalCommand =
  | { type: 'spawn'; meta: HttpCubeMeta; raw: string }
  | { type: 'get'; raw: string }
  | { type: 'clear'; raw: string }
  | { type: 'preset'; name: 'starter' | 'card'; raw: string }
  | { type: 'help'; raw: string }
  | { type: 'error'; message: string; raw: string };

/**
 * Parses authentic Portal 2 developer console commands for p2r3/HTTPortal:
 *   - script newElement(H1)
 *   - script newElement(-H1)
 *   - script newElement("Hello, World!")
 *   - script newModifier("style", "color: #22d3ee")
 *   - GET
 *   - clear / reset / help / preset starter / preset card
 */
export function parseHttportalCommand(input: string): HttportalCommand {
  const raw = input.trim();
  if (!raw) {
    return { type: 'error', message: 'Empty command. Type "help" for examples.', raw };
  }

  const lower = raw.toLowerCase();
  if (lower === 'get' || lower.startsWith('get ')) {
    return { type: 'get', raw };
  }
  if (lower === 'clear') {
    return { type: 'clear', raw };
  }
  if (lower === 'help' || lower === '?') {
    return { type: 'help', raw };
  }
  if (lower === 'preset starter' || lower === 'preset default') {
    return { type: 'preset', name: 'starter', raw };
  }
  if (lower === 'preset card' || lower === 'preset portal') {
    return { type: 'preset', name: 'card', raw };
  }

  // Strip optional leading "script " prefix used in Portal 2 console
  const body = raw.replace(/^script\s+/i, '').trim();

  // Match newElement("text") or newElement('text')
  const textMatch = body.match(/^newElement\(\s*(["'])([\s\S]*)\1\s*\)\s*;?$/i);
  if (textMatch) {
    const content = textMatch[2];
    return {
      type: 'spawn',
      meta: createTextCubeMeta(content),
      raw,
    };
  }

  // Match newElement(H1) or newElement(-H1)
  const tagMatch = body.match(/^newElement\(\s*(-?)([A-Za-z][A-Za-z0-9]*)\s*\)\s*;?$/i);
  if (tagMatch) {
    const closing = tagMatch[1] === '-';
    const tag = tagMatch[2].toUpperCase();
    const meta = createElementCubeMeta(tag, closing);
    if (!meta) {
      return {
        type: 'error',
        message: `Unrecognized or restricted element type: ${tag}. Try H1, P, DIV, B, BUTTON, MARQUEE.`,
        raw,
      };
    }
    return { type: 'spawn', meta, raw };
  }

  // Match newModifier("style", "color: red")
  const modMatch = body.match(
    /^newModifier\(\s*(["'])([^"']+)\1\s*,\s*(["'])([\s\S]*)\3\s*\)\s*;?$/i
  );
  if (modMatch) {
    const modName = modMatch[2];
    const modVal = modMatch[4];
    const meta = createModifierCubeMeta(modName, modVal);
    if (!meta) {
      return {
        type: 'error',
        message: `Invalid modifier "${modName}". Use safe HTML attributes like "style" or "title".`,
        raw,
      };
    }
    return { type: 'spawn', meta, raw };
  }

  return {
    type: 'error',
    message: `Unknown command "${raw}". Try: script newElement(H1), script newElement("Hi!"), script newModifier("style", "color: cyan"), or GET`,
    raw,
  };
}

export interface PresetCubePlacement {
  id: string;
  x: number;
  y: number;
  httpMeta: HttpCubeMeta;
}

/**
 * Starter HTTPortal cube layout sitting neatly across the chamber shelves so
 * players immediately see cubes compiling into a live webpage and can stack/portal them.
 */
export function getHttportalPreset(name: 'starter' | 'card' = 'starter'): PresetCubePlacement[] {
  const h1Open = createElementCubeMeta('H1', false)!;
  const h1Close = createElementCubeMeta('H1', true)!;
  const pOpen = createElementCubeMeta('P', false)!;
  const pClose = createElementCubeMeta('P', true)!;
  const btnOpen = createElementCubeMeta('BUTTON', false)!;
  const btnClose = createElementCubeMeta('BUTTON', true)!;
  const divOpen = createElementCubeMeta('DIV', false)!;
  const divClose = createElementCubeMeta('DIV', true)!;

  if (name === 'card') {
    return [
      // Upper shelf: styled Aperture box
      { id: 'http-c1', x: 240, y: 244, httpMeta: divOpen },
      {
        id: 'http-c2',
        x: 240,
        y: 212,
        httpMeta: createModifierCubeMeta('style', 'border: 2px solid #22d3ee; padding: 14px; border-radius: 10px; background: #0f172a')!,
      },
      { id: 'http-c3', x: 320, y: 244, httpMeta: h1Open },
      {
        id: 'http-c4',
        x: 320,
        y: 212,
        httpMeta: createModifierCubeMeta('style', 'color: #fb923c; margin: 0 0 8px 0')!,
      },
      { id: 'http-c5', x: 400, y: 244, httpMeta: createTextCubeMeta('Aperture HTTP/1.1') },
      { id: 'http-c6', x: 480, y: 244, httpMeta: h1Close },
      // Lower floor: button + closing div
      { id: 'http-c7', x: 340, y: 452, httpMeta: btnOpen },
      { id: 'http-c8', x: 420, y: 452, httpMeta: createTextCubeMeta('Portal Cubes to Edit!') },
      { id: 'http-c9', x: 500, y: 452, httpMeta: btnClose },
      { id: 'http-c10', x: 580, y: 452, httpMeta: divClose },
    ];
  }

  return [
    // Upper shelf: <H1> (with stacked cyan style modifier!) "Hello, Portal 2!" </H1>
    { id: 'http-1', x: 250, y: 244, httpMeta: h1Open },
    {
      id: 'http-2',
      x: 250,
      y: 212,
      httpMeta: createModifierCubeMeta('style', 'color: #22d3ee; letter-spacing: 0.03em')!,
    },
    { id: 'http-3', x: 340, y: 244, httpMeta: createTextCubeMeta('Hello from Portal 2!') },
    { id: 'http-4', x: 430, y: 244, httpMeta: h1Close },
    // Lower floor: <P> "Carry (F) or portal cubes to rebuild this page." </P>
    { id: 'http-5', x: 330, y: 452, httpMeta: pOpen },
    {
      id: 'http-6',
      x: 330,
      y: 420,
      httpMeta: createModifierCubeMeta('style', 'color: #fbbf24')!,
    },
    {
      id: 'http-7',
      x: 420,
      y: 452,
      httpMeta: createTextCubeMeta('Carry (F), stack, or portal cubes to edit this live page!'),
    },
    { id: 'http-8', x: 510, y: 452, httpMeta: pClose },
  ];
}
