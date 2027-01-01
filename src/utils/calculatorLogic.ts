const BINARY_OPERATORS = new Set(['+', '-', '×', '÷', '^']);

export function formatCalculatorNumber(value: number): string {
  if (!Number.isFinite(value)) return 'Error';
  if (Object.is(value, -0) || Math.abs(value) < 1e-12) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e12 || (abs > 0 && abs < 1e-7)) {
    return value.toExponential(6).replace(/\.?0+e/, 'e');
  }
  const rounded = Math.round(value * 1e10) / 1e10;
  return Object.is(rounded, -0) ? '0' : String(rounded);
}

/**
 * Safely evaluates scientific calculator expressions with support for:
 * - Unicode ×, ÷, π
 * - Implicit multiplication: 2π, 3(4+5), (2)(3), π(2), (5)2, ππ
 * - Power operator (^) with proper unary negation handling: -2^2 => -4, (-2)^2 => 4
 * - Auto-closing unclosed opening parentheses
 */
export function evaluateCalculatorExpression(expr: string): string {
  let raw = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');

  if (!raw) return '0';

  // Auto-close unmatched opening parentheses so expressions like "(2+3" evaluate cleanly
  let openCount = 0;
  for (const ch of raw) {
    if (ch === '(') openCount++;
    else if (ch === ')') openCount--;
  }
  if (openCount < 0) return 'Error';
  if (openCount > 0) {
    raw += ')'.repeat(openCount);
  }

  // Insert explicit multiplication for implicit forms before substituting π
  raw = raw
    .replace(/([0-9.)π])(?=[(π])/g, '$1*')
    .replace(/([)π])(?=[0-9.])/g, '$1*');

  const sanitized = raw.replace(/π/g, `(${Math.PI})`);

  if (!/^[0-9+\-*/().^]+$/.test(sanitized)) {
    return 'Error';
  }

  // Prevent invalid consecutive operators like "**", "/*", "//", "^^" (while keeping unary +/- after operators or '(')
  if (/[*/^]{2,}|^[*/^]|[+\-*/^(]$/.test(sanitized)) {
    return 'Error';
  }

  try {
    // JS forbids unary +/- directly before ** (e.g., "-2**2" throws SyntaxError).
    // Convert standard math "-a^b" into "-(a**b)" while preserving "(-a)^b".
    const jsExpr = sanitized
      .replace(/(^|[+\-*/(])-((\d+(\.\d+)?|\([^()]+\))\^)/g, '$1-($2')
      .replace(/\^/g, '**');

    // Close any synthetic paren added for unary negation before power
    let bal = 0;
    for (const ch of jsExpr) {
      if (ch === '(') bal++;
      else if (ch === ')') bal--;
    }
    const balancedJsExpr = bal > 0 ? jsExpr + ')'.repeat(bal) : jsExpr;

    const fn = new Function(`"use strict"; return (${balancedJsExpr});`);
    const result = fn();
    if (typeof result !== 'number' || !Number.isFinite(result)) return 'Error';
    return formatCalculatorNumber(result);
  } catch {
    return 'Error';
  }
}

/**
 * Pure state transition when appending a token to the calculator display.
 */
export function appendCalculatorToken(
  prev: string,
  val: string,
  wasJustEvaluated: boolean
): string {
  const isOperator = BINARY_OPERATORS.has(val);

  if (prev === 'Error') {
    if (val === '.') return '0.';
    if (isOperator && val !== '-') return '0' + val;
    return val;
  }

  // After '=', typing a digit, '.', 'π', or '(' starts a fresh calculation,
  // while typing an operator chains from the previous result.
  if (wasJustEvaluated && !isOperator && val !== ')') {
    return val === '.' ? '0.' : val;
  }

  // Guard against multiple decimal points within the current numeric token
  if (val === '.') {
    const currentToken = prev.split(/[+\-×÷^()]/).pop() ?? '';
    if (currentToken.includes('.')) return prev;
    if (currentToken === '') return prev + '0.';
  }

  // Replace trailing binary operator instead of producing invalid "5+×3"
  // (still permit unary '-' after ×, ÷, ^, or '(' such as "5×-3")
  if (isOperator && prev.length > 0) {
    const lastChar = prev[prev.length - 1];
    if (BINARY_OPERATORS.has(lastChar)) {
      if (val === '-' && (lastChar === '×' || lastChar === '÷' || lastChar === '^')) {
        return prev + val;
      }
      if (prev.length === 1 && lastChar === '-') {
        return prev;
      }
      return prev.slice(0, -1) + val;
    }
  }

  if (prev === '0') {
    if (val === '.' || isOperator) {
      return '0' + val;
    }
    return val;
  }

  return prev + val;
}
