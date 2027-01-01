import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  appendCalculatorToken,
  evaluateCalculatorExpression,
  formatCalculatorNumber,
} from './calculatorLogic';

describe('calculatorLogic', () => {
  it('handles basic arithmetic and floating-point precision cleanly', () => {
    assert.equal(evaluateCalculatorExpression('0.1+0.2'), '0.3');
    assert.equal(evaluateCalculatorExpression('12×8÷4'), '24');
    assert.equal(evaluateCalculatorExpression('(18 + 24) ÷ 6'), '7');
    assert.equal(evaluateCalculatorExpression('2^10'), '1024');
  });

  it('supports implicit multiplication with π and parentheses', () => {
    assert.equal(evaluateCalculatorExpression('3(4+5)'), '27');
    assert.equal(evaluateCalculatorExpression('(2+3)(4+1)'), '25');
    assert.equal(evaluateCalculatorExpression('(5)2'), '10');
    const twoPi = Number(evaluateCalculatorExpression('2π'));
    assert.ok(Math.abs(twoPi - 2 * Math.PI) < 1e-8);
    const piSquared = Number(evaluateCalculatorExpression('ππ'));
    assert.ok(Math.abs(piSquared - Math.PI * Math.PI) < 1e-8);
  });

  it('handles unary minus with exponentiation without SyntaxError', () => {
    assert.equal(evaluateCalculatorExpression('-2^2'), '-4');
    assert.equal(evaluateCalculatorExpression('(-2)^2'), '4');
    assert.equal(evaluateCalculatorExpression('10 + -2^3'), '2');
  });

  it('auto-closes unclosed parentheses and rejects invalid expressions', () => {
    assert.equal(evaluateCalculatorExpression('(4+6'), '10');
    assert.equal(evaluateCalculatorExpression('10÷0'), 'Error');
    assert.equal(evaluateCalculatorExpression('5+)'), 'Error');
    assert.equal(evaluateCalculatorExpression('alert(1)'), 'Error');
  });

  it('replaces consecutive operators cleanly while allowing unary minus', () => {
    assert.equal(appendCalculatorToken('5+', '×', false), '5×');
    assert.equal(appendCalculatorToken('5×', '÷', false), '5÷');
    assert.equal(appendCalculatorToken('5×', '-', false), '5×-');
    assert.equal(appendCalculatorToken('12.3', '.', false), '12.3');
    assert.equal(appendCalculatorToken('42', '7', true), '7');
    assert.equal(appendCalculatorToken('42', '+', true), '42+');
  });

  it('normalizes negative zero and scientific notation cleanly', () => {
    assert.equal(formatCalculatorNumber(-0), '0');
    assert.equal(formatCalculatorNumber(1e-13), '0');
    assert.equal(formatCalculatorNumber(Infinity), 'Error');
  });
});
