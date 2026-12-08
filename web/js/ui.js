// DOM / Canvas / 交互小工具
import { sfx } from './audio.js';
import { store } from './store.js';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function $(sel, root = document) { return root.querySelector(sel); }
export function $$(sel, root = document) { return [...root.querySelectorAll(sel)]; }

export function toast(msg, ms = 1800) {
  const t = h('div', { class: 'toast' }, msg);
  document.body.append(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .2s'; }, ms - 200);
  setTimeout(() => t.remove(), ms);
}

export function vibrate(pattern = 12) {
  if (!store.state.settings.vibrate) return;
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch {} }
}

export function feedback(kind) {
  if (kind === 'ok') { sfx.ok(); vibrate(10); }
  else if (kind === 'err') { sfx.err(); vibrate([18, 40, 18]); }
  else sfx.tap();
}

export function starsHtml(n, total = 3) {
  let s = '';
  for (let i = 0; i < total; i++) s += `<i class="${i < n ? 'on' : ''}">★</i>`;
  return s;
}

export function fmtPct(x) { return Math.round((x || 0) * 100) + '%'; }
export function fmtMs(x) { return (x && x > 0) ? Math.round(x) + 'ms' : '—'; }
export function fmtSec(x) { return (x || 0).toFixed(1) + 's'; }

// 适配画布：按 CSS 尺寸与 DPR 设置像素尺寸
export function fitCanvas(canvas, aspect) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const rect = canvas.getBoundingClientRect();
  let w = rect.width || canvas.parentElement.clientWidth || 320;
  let h = rect.height || (aspect ? w / aspect : w);
  if (aspect) h = w / aspect;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function sheet({ title, bodyHtml, actions = [] }) {
  const close = () => wrap.remove();
  const wrap = h('div', { class: 'sheet', onclick: (e) => { if (e.target === wrap) close(); } },
    h('div', { class: 'sheet-in' },
      h('h3', {}, title),
      h('div', { html: bodyHtml }),
      h('div', { style: { display: 'flex', gap: '10px', marginTop: '16px' } },
        ...actions.map((a) => h('button', {
          class: 'btn ' + (a.kind || 'ghost'),
          onclick: () => { a.onClick && a.onClick(); if (a.close !== false) close(); },
        }, a.label)),
        h('button', { class: 'btn ghost', onclick: close }, '知道了')
      )
    )
  );
  document.body.append(wrap);
  return { close };
}

export function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

// 逐帧等待（可用于可中断的游戏循环）
export function raf() { return new Promise((r) => requestAnimationFrame(r)); }

export function dashedLine(ctx, x1, y1, x2, y2, color, dash = [6, 6]) {
  ctx.save();
  ctx.setLineDash(dash);
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function easeOut(t) { return 1 - Math.pow(1 - t, 3); }

export function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
