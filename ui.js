'use strict'
// DOM helpers shared by the editor: elements, icons, popup menus, modal dialogs and the notification bar.
const $ = s => document.querySelector(s)

function h(tag, props, ...children) {
  const e = document.createElement(tag)
  let value
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue
    if (k === 'class') e.className = v
    else if (k === 'text') e.textContent = v
    else if (k === 'style') e.style.cssText = v
    else if (k === 'value') value = v
    else if (k === 'dataset') Object.assign(e.dataset, v)
    else if (k.startsWith('on')) e[k] = v
    else if (['checked', 'disabled', 'hidden', 'multiple', 'selected', 'readOnly'].includes(k)) e[k] = Boolean(v)
    else e.setAttribute(k, v === true ? '' : v)
  }
  for (const c of children.flat(Infinity)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c))
  if (value !== undefined) e.value = value
  return e
}

const SVG = 'http://www.w3.org/2000/svg'
function icon(id, size = 16) {
  const s = document.createElementNS(SVG, 'svg')
  s.setAttribute('class', 'icon i' + size)
  s.setAttribute('aria-hidden', 'true')
  const u = document.createElementNS(SVG, 'use')
  u.setAttribute('href', '#i-' + id)
  s.append(u)
  return s
}

// Popup menus: items are {label, icon, disabled, checked, onClick}, '-' for a separator, or {header}
let menuOpen = null
function closeMenu() {
  if (!menuOpen) return
  const {el, anchor, outside} = menuOpen
  menuOpen = null
  el.remove()
  anchor.setAttribute('aria-expanded', 'false')
  document.removeEventListener('pointerdown', outside, true)
}
function popup(anchor, items, {cls = ''} = {}) {
  const again = menuOpen?.anchor === anchor
  closeMenu()
  if (again) return
  const el = h('div', {class: 'menu ' + cls, role: 'menu'})
  for (const it of items) {
    if (it === '-') { el.append(h('div', {class: 'msep', role: 'separator'})); continue }
    if (it.header) { el.append(h('div', {class: 'mhead'}, it.header)); continue }
    el.append(h('button', {type: 'button', class: 'mitem' + (it.checked ? ' checked' : ''), role: it.checked != null ? 'menuitemradio' : 'menuitem',
      'aria-checked': it.checked != null ? String(Boolean(it.checked)) : null, disabled: it.disabled,
      onclick: () => { closeMenu(); anchor.focus(); it.onClick?.() }}, it.icon ? icon(it.icon) : h('span', {class: 'micon'}), h('span', {}, it.label)))
  }
  document.body.append(el)
  const r = anchor.getBoundingClientRect()
  el.style.maxHeight = Math.max(160, innerHeight - r.bottom - 12) + 'px'
  el.style.left = Math.max(4, Math.min(r.left, innerWidth - el.offsetWidth - 6)) + 'px'
  el.style.top = r.bottom + 1 + 'px'
  const enabled = () => [...el.querySelectorAll('.mitem:not(:disabled)')]
  el.onkeydown = e => {
    const list = enabled(), i = list.indexOf(document.activeElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); list[(i + 1) % list.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); list[(i - 1 + list.length) % list.length]?.focus() }
    else if (e.key === 'Home') { e.preventDefault(); list[0]?.focus() }
    else if (e.key === 'End') { e.preventDefault(); list.at(-1)?.focus() }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); anchor.focus() }
  }
  const outside = e => { if (!el.contains(e.target) && !anchor.contains(e.target)) closeMenu() }
  menuOpen = {el, anchor, outside}
  anchor.setAttribute('aria-expanded', 'true')
  document.addEventListener('pointerdown', outside, true)
  ;(el.querySelector('.mitem.checked:not(:disabled)') || enabled()[0])?.focus()
}
addEventListener('resize', closeMenu)

// Modal dialogs. Each button: {label, primary, value, onClick}. onClick returning false keeps the dialog open.
let modalCount = 0
function modal({title, subtitle, body, buttons = [], cls = '', footLeft, onReady}) {
  let resolve
  const result = new Promise(r => resolve = r)
  const id = 'dlg' + ++modalCount
  const message = h('p', {class: 'dmsg', role: 'alert'})
  const d = h('dialog', {class: 'dlg ' + cls, 'aria-labelledby': id + 't'})
  const close = value => { if (!d.open) return; d.close(); d.remove(); resolve(value) }
  const foot = h('div', {class: 'dfoot'}, h('div', {class: 'dleft'}, footLeft))
  const controls = []
  for (const b of buttons) {
    const btn = h('button', {type: 'button', class: b.primary ? 'btn primary' : 'btn', disabled: b.disabled, id: b.id})
    btn.textContent = b.label
    btn.onclick = async () => {
      message.textContent = ''
      if (!b.onClick) return close(b.value ?? null)
      const was = controls.map(c => c.disabled)
      controls.forEach(c => c.disabled = true)
      try {
        const r = await b.onClick()
        if (r !== false) close(r)
      } catch (e) { message.textContent = e.message }
      finally { controls.forEach((c, i) => c.disabled = was[i]) }
    }
    controls.push(btn)
    foot.append(btn)
  }
  d.append(h('div', {class: 'dhead'}, h('h2', {id: id + 't'}, title), subtitle && h('p', {class: 'dsub'}, subtitle),
    h('button', {type: 'button', class: 'dclose', 'aria-label': 'Close', onclick: () => close(null)}, '×')), h('div', {class: 'dbody'}, body, message), foot)
  d.oncancel = e => { e.preventDefault(); close(null) }
  document.body.append(d)
  d.showModal()
  const api = {close, result, el: d, message: t => message.textContent = t || '', button: label => controls.find(c => c.textContent === label)}
  onReady?.(api)
  return api
}
const ask = o => modal(o).result
async function confirmBox(title, text, ok = 'OK') {
  return Boolean(await ask({title, body: h('p', {class: 'dtext'}, text), cls: 'small', buttons: [{label: ok, primary: true, value: true}, {label: 'Cancel', value: false}]}))
}

// Notification bar under the ribbon
function notify(text, {kind = 'info', retry} = {}) {
  const n = $('#notice')
  n.replaceChildren()
  n.className = kind
  if (!text) return
  n.append(kind === 'busy' ? h('span', {class: 'spin', 'aria-hidden': 'true'}) : icon(kind === 'error' ? 'warn' : 'info'), h('span', {}, text))
  if (retry) n.append(h('button', {type: 'button', class: 'linkbtn', onclick: retry}, 'Try again'))
  n.append(h('button', {type: 'button', class: 'nclose', 'aria-label': 'Dismiss', onclick: () => notify('')}, '×'))
  clearTimeout(notify.timer)
  if (kind === 'info') notify.timer = setTimeout(() => { if (n.className === 'info' && n.textContent.includes(text)) notify('') }, 10000)
}
let busyDepth = 0
// Work that finishes quickly shows nothing, so the page doesn't jump. Longer work shows "Loading…" after a moment.
async function busy(text, fn) {
  if (busyDepth) return fn()
  busyDepth++
  $('main').inert = true
  document.body.dataset.busy = '1'
  const later = setTimeout(() => { notify(text, {kind: 'busy'}); document.body.classList.add('working') }, 250)
  try {
    const r = await fn()
    if ($('#notice').className === 'busy') notify('')
    return r
  } catch (e) {
    notify(e.message, {kind: 'error', retry: e.validation ? null : () => busy(text, fn)})
  } finally {
    clearTimeout(later)
    busyDepth--
    $('main').inert = false
    delete document.body.dataset.busy
    document.body.classList.remove('working')
  }
}

function download(name, data, type) {
  const a = h('a', {href: URL.createObjectURL(new Blob([data], {type})), download: name})
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
const safeName = s => s.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim()
