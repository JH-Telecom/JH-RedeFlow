import assert from 'node:assert/strict';
import test from 'node:test';
import { isCallPaused, pausedMinutesOf, slaElapsedMinutes } from '../src/sla.js';
import { dueSoonCalls } from '../src/due-soon.js';
import { nearDeadlineCalls } from '../src/sla-alerts.js';
import { queueMinutes } from '../../frontend/src/lib/sla.ts';
import type { Call } from '../src/types.js';

const now = Date.parse('2026-12-01T12:00:00-03:00');
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const base: Call = { id: 'c', orderNumber: '1', bdesk: '', officeTrack: '', client: '', type: 'NOC ACESSO', reason: '', region: 'Leste', city: '', olt: '', slotPon: '', status: 'Atribuido', openedAt: ago(340), notes: '' };

test('pause: queue time stops while paused and keeps the finished pauses', () => {
  // Aberto ha 5h40; pausou 1h ha 3h (ja retomado: 60 min) e esta pausado de novo ha 30 min.
  const call = { ...base, pausedMinutes: 60, pausedAt: ago(30) };
  assert.equal(isCallPaused(call), true);
  assert.equal(Math.round(pausedMinutesOf(call, now)), 90);
  assert.equal(Math.round(slaElapsedMinutes(call, now)), 250);
  assert.equal(queueMinutes(call, now), 250);
  // Encerrado: a pausa em aberto nao conta mais (o tempo cheio vale nos relatorios).
  assert.equal(isCallPaused({ ...call, status: 'Finalizado' }), false);
});

test('pause: paused calls leave "vencendo" and the WhatsApp deadline alert', () => {
  const nearly = { ...base, id: 'near', openedAt: ago(350) };
  const paused = { ...nearly, id: 'paused', pausedAt: ago(5) };
  const resumedWithCredit = { ...nearly, id: 'credit', pausedMinutes: 120 };
  assert.deepEqual(dueSoonCalls([nearly, paused, resumedWithCredit], now).dueSoon.map((call) => call.id), ['near']);
  assert.deepEqual(nearDeadlineCalls([nearly, paused, resumedWithCredit], 60, now).map((call) => call.id), ['near']);
});
