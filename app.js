'use strict'
// Legacy Advanced Find: query editor, results grid, saved views, and the record and view commands.
const {demo, originUrl} = connection
const api = (path, opts) => connection.api(path, opts)
const PAGE = 50, EXPORT_MAX = 10000
const FVK = '@OData.Community.Display.V1.FormattedValue', LNK = '@Microsoft.Dynamics.CRM.lookuplogicalname'
const MORE = '@Microsoft.Dynamics.CRM.morerecords', TOTAL = '@Microsoft.Dynamics.CRM.totalrecordcount', OVER = '@Microsoft.Dynamics.CRM.totalrecordcountlimitexceeded'
const LOOKUPS = new Set(['Lookup', 'Customer', 'Owner'])
const NUMERIC = new Set(['Integer', 'BigInt', 'Decimal', 'Double', 'Money'])
const CAST = {Picklist: 'PicklistAttributeMetadata', State: 'StateAttributeMetadata', Status: 'StatusAttributeMetadata', Boolean: 'BooleanAttributeMetadata', MultiSelectPicklist: 'MultiSelectPicklistAttributeMetadata'}
const TYPES = new Set(['String', 'Memo', 'Integer', 'BigInt', 'Decimal', 'Double', 'Money', 'DateTime', 'Lookup', 'Customer', 'Owner', 'Picklist', 'State', 'Status', 'Boolean', 'Uniqueidentifier', 'MultiSelectPicklist'])
const orgKey = demo ? 'sample' : originUrl
const S = {
  ent: null, q: null, view: {kind: 'new'}, details: true, screen: 'query',
  res: {page: 1, rows: [], more: false, total: -1, over: false, sel: new Set(), letter: ''},
  sv: {entity: null, state: 0, rows: [], sel: new Set(), sort: 'name', asc: true},
  // Edit in Grid: pending changes are kept per record id until saved or discarded
  edit: {on: false, changes: new Map(), errors: new Map()},
}
let focusNext = null

// ---------- Metadata ----------
const ents = new Map(), attrSync = new Map(), relSync = new Map(), optSync = new Map()
const caches = {attr: new Map(), rel: new Map(), opt: new Map(), views: new Map(), edit: new Map()}
const lbl = l => l?.UserLocalizedLabel?.Label || l?.LocalizedLabels?.[0]?.Label || ''
const byLabel = (a, b) => a.label.localeCompare(b.label)
const entLabel = k => ents.get(k)?.label || k
const entPlural = k => ents.get(k)?.plural || k
const attrOf = (e, n) => attrSync.get(e)?.map.get(n)
const optsOf = (e, a) => optSync.get(e + '|' + a.type)?.get(a.key)
const afTables = () => [...ents.values()].filter(e => e.af).sort((a, b) => a.plural.localeCompare(b.plural))
const valid = v => v !== false && v?.Value !== false
function cached(map, key, fn) {
  if (!map.has(key)) map.set(key, fn().catch(e => { map.delete(key); throw e }))
  return map.get(key)
}
async function loadEntities() {
  const d = await api('EntityDefinitions?$select=LogicalName,DisplayName,DisplayCollectionName,EntitySetName,PrimaryIdAttribute,PrimaryNameAttribute,ObjectTypeCode,IsValidForAdvancedFind')
  for (const t of d.value) {
    if (!t.EntitySetName || !t.PrimaryIdAttribute) continue
    const label = lbl(t.DisplayName) || t.LogicalName
    ents.set(t.LogicalName, {key: t.LogicalName, label, plural: lbl(t.DisplayCollectionName) || label, set: t.EntitySetName, id: t.PrimaryIdAttribute,
      name: t.PrimaryNameAttribute, otc: t.ObjectTypeCode, af: valid(t.IsValidForAdvancedFind) && Boolean(lbl(t.DisplayName))})
  }
}
function attrs(k) {
  return cached(caches.attr, k, async () => {
    const base = `EntityDefinitions(LogicalName='${k}')/Attributes`
    const [all, lk] = await Promise.all([api(base + '?$select=LogicalName,DisplayName,AttributeType,AttributeTypeName,IsValidForRead,IsValidForAdvancedFind,IsValidForUpdate,AttributeOf'),
      api(base + '/Microsoft.Dynamics.CRM.LookupAttributeMetadata?$select=LogicalName,Targets')])
    const targets = new Map(lk.value.map(a => [a.LogicalName, a.Targets || []]))
    const list = []
    for (const f of all.value) {
      const type = f.AttributeTypeName?.Value === 'MultiSelectPicklistType' ? 'MultiSelectPicklist' : f.AttributeType
      if (!TYPES.has(type) || f.AttributeOf || f.IsValidForRead === false || !valid(f.IsValidForAdvancedFind)) continue
      let t = targets.get(f.LogicalName) || []
      if (!t.length && type === 'Owner') t = ['systemuser', 'team']
      if (!t.length && type === 'Customer') t = ['account', 'contact']
      list.push({key: f.LogicalName, label: lbl(f.DisplayName) || f.LogicalName, type, targets: t, upd: f.IsValidForUpdate !== false})
    }
    list.sort(byLabel)
    const r = {list, map: new Map(list.map(a => [a.key, a]))}
    attrSync.set(k, r)
    return r
  })
}
function rels(k) {
  return cached(caches.rel, k, async () => {
    const [d, a] = await Promise.all([api(`EntityDefinitions(LogicalName='${k}')?$select=LogicalName&$expand=` +
      'ManyToOneRelationships($select=SchemaName,ReferencedEntity,ReferencedAttribute,ReferencingAttribute,IsValidForAdvancedFind),' +
      'OneToManyRelationships($select=SchemaName,ReferencingEntity,ReferencingAttribute,ReferencedAttribute,IsValidForAdvancedFind),' +
      'ManyToManyRelationships($select=SchemaName,Entity1LogicalName,Entity2LogicalName,IntersectEntityName,Entity1IntersectAttribute,Entity2IntersectAttribute,IsValidForAdvancedFind)'), attrs(k)])
    const list = []
    for (const r of d.ManyToOneRelationships || []) if (valid(r.IsValidForAdvancedFind) && ents.get(r.ReferencedEntity)?.af && a.map.has(r.ReferencingAttribute))
      list.push({key: 'n1|' + r.SchemaName, kind: 'n1', entity: r.ReferencedEntity, from: r.ReferencedAttribute, to: r.ReferencingAttribute, label: `${a.map.get(r.ReferencingAttribute).label} (${entLabel(r.ReferencedEntity)})`})
    for (const r of d.OneToManyRelationships || []) if (valid(r.IsValidForAdvancedFind) && ents.get(r.ReferencingEntity)?.af)
      list.push({key: '1n|' + r.SchemaName, kind: '1n', entity: r.ReferencingEntity, from: r.ReferencingAttribute, to: r.ReferencedAttribute, attr: r.ReferencingAttribute, label: `${entPlural(r.ReferencingEntity)} (${r.ReferencingAttribute})`})
    for (const r of d.ManyToManyRelationships || []) {
      const mine = r.Entity1LogicalName === k, other = mine ? r.Entity2LogicalName : r.Entity1LogicalName
      if (!valid(r.IsValidForAdvancedFind) || !ents.get(other)?.af) continue
      list.push({key: 'nn|' + r.SchemaName, kind: 'nn', entity: other, intersect: r.IntersectEntityName, ifrom: mine ? r.Entity1IntersectAttribute : r.Entity2IntersectAttribute,
        ito: ents.get(k).id, from: ents.get(other).id, to: mine ? r.Entity2IntersectAttribute : r.Entity1IntersectAttribute, label: `${entPlural(other)} (${r.SchemaName})`})
    }
    list.sort(byLabel)
    relSync.set(k, list)
    nameRelationships(list)
    return list
  })
}
// One-to-many relationships are named after the lookup column on the other table. Fetch those labels in the background,
// 80 tables per request, and fall back to one request per table if the environment refuses the batched query.
function relabel(r) {
  for (const o of document.querySelectorAll(`option[data-rel="${CSS.escape(r.key)}"]`)) o.textContent = r.label
}
async function nameRelationships(list) {
  const todo = list.filter(r => r.kind === '1n' && !r.named)
  const name = (e, n, label) => { if (!label) return; for (const r of todo) if (!r.named && r.entity === e && r.attr === n) { r.label = `${entPlural(e)} (${label})`; r.named = true; relabel(r) } }
  for (const r of todo) name(r.entity, r.attr, attrOf(r.entity, r.attr)?.label)
  const open = () => todo.filter(r => !r.named)
  const tables = [...new Set(open().map(r => r.entity))]
  const inList = v => ({Type: 'System.String[]', Value: JSON.stringify(v)})
  try {
    for (let i = 0; i < tables.length; i += 80) {
      const chunk = tables.slice(i, i + 80), cols = [...new Set(open().filter(r => chunk.includes(r.entity)).map(r => r.attr))]
      if (!cols.length) continue
      const query = {Criteria: {FilterOperator: 'And', Conditions: [{PropertyName: 'LogicalName', ConditionOperator: 'In', Value: inList(chunk)}]},
        Properties: {AllProperties: false, PropertyNames: ['LogicalName', 'Attributes']},
        AttributeQuery: {Criteria: {FilterOperator: 'And', Conditions: [{PropertyName: 'LogicalName', ConditionOperator: 'In', Value: inList(cols)}]},
          Properties: {AllProperties: false, PropertyNames: ['LogicalName', 'DisplayName']}}}
      const d = await api(`RetrieveMetadataChanges(Query=@q)?@q=${encodeURIComponent(JSON.stringify(query))}`)
      for (const m of d.EntityMetadata || []) for (const at of m.Attributes || []) name(m.LogicalName, at.LogicalName, lbl(at.DisplayName))
    }
    return
  } catch {}
  const jobs = tables.filter(e => open().some(r => r.entity === e))
  const work = async () => {
    while (jobs.length) {
      const e = jobs.shift(), cols = [...new Set(open().filter(r => r.entity === e).map(r => r.attr))]
      try {
        const d = await api(`EntityDefinitions(LogicalName='${e}')/Attributes?$select=LogicalName,DisplayName&$filter=${cols.map(n => `LogicalName eq '${n}'`).join(' or ')}`)
        for (const x of d.value) name(e, x.LogicalName, lbl(x.DisplayName))
      } catch {}
    }
  }
  await Promise.all([work(), work(), work(), work()])
}
function options(k, a) {
  return cached(caches.opt, k + '|' + a.type, async () => {
    const expand = a.type === 'Boolean' ? 'OptionSet($select=TrueOption,FalseOption)' : ['Picklist', 'MultiSelectPicklist'].includes(a.type) ? 'OptionSet($select=Options),GlobalOptionSet($select=Options)' : 'OptionSet($select=Options)'
    const d = await api(`EntityDefinitions(LogicalName='${k}')/Attributes/Microsoft.Dynamics.CRM.${CAST[a.type]}?$select=LogicalName&$expand=${expand}`)
    const map = new Map()
    for (const f of d.value) {
      if (a.type === 'Boolean') { map.set(f.LogicalName, [{value: '0', label: lbl(f.OptionSet?.FalseOption?.Label) || 'No'}, {value: '1', label: lbl(f.OptionSet?.TrueOption?.Label) || 'Yes'}]); continue }
      const list = f.OptionSet?.Options?.length ? f.OptionSet.Options : f.GlobalOptionSet?.Options || []
      map.set(f.LogicalName, list.map(o => ({value: String(o.Value), label: lbl(o.Label) || String(o.Value)})))
    }
    optSync.set(k + '|' + a.type, map)
    return map
  })
}
const loadOptions = (e, a) => a && CAST[a.type] ? options(e, a).catch(() => null) : null
function walkConds(q, fn) {
  const group = (g, e) => { for (const i of g.items) i.kind === 'group' ? group(i, e) : fn(i, e, g) }
  const link = l => { group(l.filter, l.name); l.links.forEach(link) }
  group(q.filter, q.entity)
  q.links.forEach(link)
}
function walkGroups(q, fn) {
  const group = g => { fn(g); for (const i of g.items) if (i.kind === 'group') group(i) }
  const link = l => { group(l.filter); l.links.forEach(link) }
  group(q.filter)
  q.links.forEach(link)
}
async function prepare(q) {
  const names = new Set([q.entity])
  const link = l => { names.add(l.name); l.links.forEach(link) }
  q.links.forEach(link)
  q.colLinks.forEach(l => names.add(l.name))
  await Promise.all([...names].map(e => Promise.all([attrs(e), rels(e).catch(() => [])])))
  const jobs = []
  walkConds(q, (c, e) => jobs.push(loadOptions(e, attrOf(e, c.attr))))
  await Promise.all(jobs)
}
function linkLabel(l, parent) {
  const r = (relSync.get(parent) || []).find(x => l.intersect ? x.intersect === l.intersect && x.entity === l.name : x.kind !== 'nn' && x.entity === l.name && x.from === l.from && x.to === l.to)
  return r?.label || `${entPlural(l.name)} (${l.intersect || l.to})`
}
// New columns start wide enough for their header (100–300 px, in steps of 25 like the width presets)
let measureCtx
function autoWidth(label) {
  measureCtx ??= document.createElement('canvas').getContext('2d')
  measureCtx.font = `600 12px ${getComputedStyle(document.body).fontFamily}`
  return Math.min(300, Math.max(100, Math.ceil((measureCtx.measureText(label).width + 46) / 25) * 25))
}
function colLabel(c, colLinks = S.q.colLinks) {
  if (!c.name.includes('.')) return attrOf(S.q.entity, c.name)?.label || c.name
  const [alias, n] = c.name.split('.')
  const k = colLinks.find(x => x.alias === alias)
  return `${(k && attrOf(k.name, n)?.label) || n} (${(k && attrOf(S.q.entity, k.to)?.label) || alias})`
}
function colType(c) {
  if (!c.name.includes('.')) return attrOf(S.q.entity, c.name)?.type
  const [alias, n] = c.name.split('.'), k = S.q.colLinks.find(x => x.alias === alias)
  return k && attrOf(k.name, n)?.type
}

// ---------- Views ----------
function viewsFor(k) {
  return cached(caches.views, k, async () => {
    const [sys, mine] = await Promise.all([
      api(`savedqueries?$select=name,fetchxml,layoutxml,querytype,isdefault&$filter=returnedtypecode eq '${k}' and statecode eq 0&$orderby=name`).catch(() => ({value: []})),
      api(`userqueries?$select=name,description,fetchxml,layoutxml,_ownerid_value&$filter=returnedtypecode eq '${k}' and statecode eq 0 and querytype eq 0&$orderby=name`).catch(() => ({value: []}))])
    return {system: sys.value.filter(v => v.querytype === 0), af: sys.value.find(v => v.querytype === 1), lookup: sys.value.filter(v => v.querytype === 64), user: mine.value}
  })
}
const toView = (row, kind) => ({kind, id: kind === 'user' ? row.userqueryid : row.savedqueryid, name: row.name, description: row.description || '', fetchxml: row.fetchxml, layoutxml: row.layoutxml})
const defKey = k => `afDefault:${orgKey}:${k}`
async function newQuery(k) {
  const e = ents.get(k), v = await viewsFor(k).catch(() => null)
  let q
  if (v?.af) try { q = FX.parse(v.af.fetchxml, v.af.layoutxml, {id: e.id}); q.filter = FX.group(); q.links = [] } catch {}
  if (!q?.columns.length) q = FX.blank(k, [{name: e.name || e.id, width: 300}], e.name ? [{attr: e.name, desc: false}] : [])
  return q
}
async function applyView(v) {
  const q = FX.parse(v.fetchxml, v.layoutxml)
  const e = ents.get(q.entity)
  if (!e) throw Error(`The table ${q.entity} isn't available in Advanced Find.`)
  q.columns = q.columns.filter(c => c.name !== e.id)
  if (!q.columns.length) q.columns = [{name: e.name || e.id, width: 300}]
  await prepare(q)
  S.ent = e; S.q = q; S.view = {kind: v.kind, id: v.id, name: v.name, description: v.description || ''}; S.details = false
  resetResults()
}
function resetResults() { Object.assign(S.res, {page: 1, rows: [], more: false, total: -1, over: false, sel: new Set(), letter: ''}) }

async function selectEntity(k) {
  await busy('Loading…', async () => {
    const e = ents.get(k), q = await newQuery(k)
    await prepare(q)
    S.ent = e; S.q = q; S.view = {kind: 'new'}; S.details = true
    resetResults()
    localStorage.setItem('afEntity:' + orgKey, k)
    const def = localStorage.getItem(defKey(k))
    const row = def && (await viewsFor(k)).user.find(u => u.userqueryid === def)
    if (row) await applyView(toView(row, 'user'))
    await fillViewPicker()
    showScreen('query')
    renderQuery()
  })
}
function fillLookFor() {
  const s = $('#lookfor')
  if (s.options.length !== afTables().length) s.replaceChildren(...afTables().map(e => new Option(e.plural, e.key)))
  s.value = S.ent?.key || ''
}
async function fillViewPicker() {
  const v = await viewsFor(S.ent.key).catch(() => ({system: [], user: []}))
  const s = $('#useview')
  s.replaceChildren(new Option('[new]', 'new'),
    ...(v.system.length ? [h('optgroup', {label: 'System Views'}, v.system.map(x => new Option(x.name, 's:' + x.savedqueryid)))] : []),
    ...(v.user.length ? [h('optgroup', {label: 'My Views'}, v.user.map(x => new Option(x.name, 'u:' + x.userqueryid)))] : []))
  syncViewPicker()
}
function syncViewPicker() {
  const s = $('#useview'), want = S.view.kind === 'new' ? 'new' : (S.view.kind === 'system' ? 's:' : 'u:') + S.view.id
  if (![...s.options].some(o => o.value === want)) s.append(new Option(S.view.name, want))
  s.value = want
}

// ---------- Criteria editor ----------
function changed() { if ($('#notice').className === 'error') notify(''); renderCriteria() }
function remove(g, item) { g.items.splice(g.items.indexOf(item), 1) }
// Disable a ribbon button and say why in its tooltip
function able(id, off, why) {
  const b = $('#' + id)
  b.dataset.tip ??= b.title
  b.disabled = off
  b.title = off && why ? `${b.dataset.tip} ${why}` : b.dataset.tip
}
const runKeys = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘+Enter' : 'Ctrl+Enter'
const delBtn = (label, fn) => h('button', {type: 'button', class: 'rdel', 'aria-label': label, title: label, onclick: fn}, '×')
const rowMenu = (label, items) => h('button', {type: 'button', class: 'rowmenu', 'aria-label': label, 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: e => popup(e.currentTarget, items())}, icon('down', 8))

function renderCriteria() {
  const box = $('#filters')
  box.replaceChildren(S.details ? editor() : summary())
  $('#details').setAttribute('aria-pressed', String(S.details))
  if (S.details) {
    // Line the operators and values up in one column, however deeply a row is nested
    const left = box.getBoundingClientRect().left
    for (const r of box.querySelectorAll('.crow')) r.style.setProperty('--ind', Math.round(r.getBoundingClientRect().left - left) + 'px')
  }
  if (focusNext) { focusNext = null; box.querySelector('[data-focus]')?.focus() }
}
function editor() {
  const root = h('div', {class: 'ctree'})
  root.append(...items(S.q.filter, S.q.entity, S.q.links), ...S.q.links.map(l => linkBlock(l, S.q.entity, S.q.links)), selectRow(S.q.entity, S.q.filter, S.q.links))
  if (!S.q.filter.items.length && !S.q.links.length)
    root.append(h('p', {class: 'qhint'}, `Choose Select to add a condition, such as a field and the value it must have. To filter on a related table, pick it from the Related section. When you're ready, choose Results (${runKeys}).`))
  return root
}
const items = (g, entity, links) => g.items.map(i => i.kind === 'group' ? groupBlock(i, g, entity, links) : condRow(i, g, entity, links))

// Field picker: looks like the classic field dropdown (an underlined name with an arrow) but opens a searchable list,
// so long field lists stay fast and nothing in the browser's own dropdown changes while it is opening.
function fieldPicker(entity, value, {placeholder, label, focus, onPick, cls = ''}) {
  const text = value ? attrOf(entity, value)?.label || value : placeholder
  const btn = h('button', {type: 'button', class: 'fsel ' + cls + (value ? '' : ' empty'), 'aria-haspopup': 'listbox', 'aria-expanded': 'false',
    'aria-label': value ? `${label}: ${text}` : label, title: value ? text : null}, h('span', {class: 'ftext'}, text), icon('down', 8))
  if (focus) btn.dataset.focus = '1'
  const open = typed => openFieldList(btn, entity, value, onPick, typed)
  btn.onclick = () => open('')
  btn.onkeydown = e => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' ', 'F4'].includes(e.key)) { e.preventDefault(); open('') }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); open(e.key) }
  }
  return btn
}
function openFieldList(anchor, entity, current, onPick, typed) {
  const again = menuOpen?.anchor === anchor
  closeMenu()
  if (again && !typed) return
  const fields = attrSync.get(entity)?.list || [], related = relSync.get(entity) || []
  const listId = 'fieldlist' + ++modalCount
  const search = h('input', {type: 'search', class: 'fsearch', placeholder: 'Search fields and related tables', autocomplete: 'off', spellcheck: 'false',
    role: 'combobox', 'aria-expanded': 'true', 'aria-autocomplete': 'list', 'aria-controls': listId, 'aria-label': 'Search fields and related tables'})
  const list = h('div', {class: 'flist', role: 'listbox', id: listId, 'aria-label': `Fields and related tables for ${entPlural(entity)}`})
  const el = h('div', {class: 'fpop'}, search, list)
  let options = [], active = -1
  function setActive(i, scroll) {
    options[active]?.classList.remove('act')
    options[active]?.setAttribute('aria-selected', 'false')
    active = Math.max(0, Math.min(options.length - 1, i))
    const o = options[active]
    if (!o) return search.removeAttribute('aria-activedescendant')
    o.classList.add('act')
    o.setAttribute('aria-selected', 'true')
    search.setAttribute('aria-activedescendant', o.id)
    if (scroll) o.scrollIntoView({block: 'nearest'})
  }
  function draw() {
    const q = search.value.trim().toLowerCase()
    const hit = (...t) => !q || t.some(x => String(x || '').toLowerCase().includes(q))
    const out = []
    options = []
    active = -1
    const add = (v, text, sub) => {
      const o = h('div', {role: 'option', id: `${listId}-${options.length}`, class: 'fopt' + (v === 'f:' + current ? ' cur' : ''), 'aria-selected': 'false', dataset: {v}},
        h('span', {class: 'otext'}, text), sub && h('span', {class: 'fsub'}, sub))
      options.push(o)
      out.push(o)
    }
    const f = fields.filter(x => hit(x.label, x.key)), r = related.filter(x => hit(x.label, x.entity))
    if (f.length) { out.push(h('div', {class: 'fhead', role: 'presentation'}, 'Fields')); for (const x of f) add('f:' + x.key, x.label, q ? x.key : null) }
    if (r.length) { out.push(h('div', {class: 'fhead', role: 'presentation'}, 'Related')); for (const x of r) add('r:' + x.key, x.label) }
    if (!options.length) out.push(h('div', {class: 'fnone'}, 'No fields or related tables match.'))
    list.replaceChildren(...out)
    setActive(q ? 0 : Math.max(0, options.findIndex(o => o.classList.contains('cur'))), true)
  }
  const choose = o => { if (!o) return; closeMenu(); anchor.focus(); onPick(o.dataset.v) }
  list.onmousedown = e => e.preventDefault()
  list.onmousemove = e => { const o = e.target.closest('.fopt'); if (o && options.indexOf(o) !== active) setActive(options.indexOf(o)) }
  list.onclick = e => choose(e.target.closest('.fopt'))
  search.oninput = draw
  search.onkeydown = e => {
    const step = {ArrowDown: 1, ArrowUp: -1, PageDown: 10, PageUp: -10}[e.key]
    if (step) { e.preventDefault(); setActive(active + step, true) }
    else if (e.key === 'Enter') { e.preventDefault(); choose(options[active]) }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenu(); anchor.focus() }
    else if (e.key === 'Tab') closeMenu()
  }
  document.body.append(el)
  const r = anchor.getBoundingClientRect(), width = 330
  const below = innerHeight - r.bottom - 10, above = r.top - 10, up = below < 260 && above > below
  el.style.width = width + 'px'
  el.style.left = Math.max(4, Math.min(r.left, innerWidth - width - 6)) + 'px'
  el.style.maxHeight = Math.min(440, up ? above : below) + 'px'
  if (up) el.style.bottom = innerHeight - r.top + 2 + 'px'
  else el.style.top = r.bottom + 2 + 'px'
  const outside = e => { if (!el.contains(e.target) && !anchor.contains(e.target)) closeMenu() }
  menuOpen = {el, anchor, outside}
  anchor.setAttribute('aria-expanded', 'true')
  document.addEventListener('pointerdown', outside, true)
  search.value = typed || ''
  draw()
  search.focus()
}
async function addLink(r, links) {
  await busy('Loading…', async () => {
    await Promise.all([attrs(r.entity), rels(r.entity).catch(() => [])])
    const used = new Set()
    const walk = ls => ls.forEach(l => { used.add(l.alias); walk(l.links) })
    walk(S.q.links)
    let alias
    for (let i = 0; !alias || used.has(alias); i++) alias = String.fromCharCode(97 + Math.floor(i / 26) % 26, 97 + i % 26)
    links.push({kind: 'link', name: r.entity, from: r.from, to: r.to, alias, linkType: 'inner', intersect: r.intersect, ifrom: r.ifrom, ito: r.ito, filter: FX.group(), links: []})
  })
  changed()
}
function condRow(c, parent, entity, links) {
  const a = attrOf(entity, c.attr)
  const row = h('div', {class: 'crow' + (c.selected ? ' sel' : '') + (c.invalid ? ' invalid' : '')})
  const menu = rowMenu(`Options for ${a?.label || c.attr}`, () => [
    {label: c.selected ? 'Deselect Row' : 'Select Row', icon: 'selectrow', onClick: () => { c.selected = !c.selected; renderCriteria() }},
    {label: 'Delete', icon: 'delete', onClick: () => { remove(parent, c); changed() }}])
  const field = fieldPicker(entity, c.attr, {label: 'Field', onPick: async v => {
    if (v.startsWith('r:')) {
      const r = relSync.get(entity)?.find(x => x.key === v.slice(2))
      if (!r) return
      remove(parent, c)
      return addLink(r, links)
    }
    const n = attrOf(entity, v.slice(2))
    if (!n || n.key === c.attr) return
    loadOptions(entity, n)
    Object.assign(c, {attr: n.key, op: FX.defaultOp(n), values: [], names: [], types: [], raw: false, invalid: false})
    focusNext = c
    changed()
  }})
  const ops = FX.operators(a)
  if (!ops.includes(c.op)) ops.push(c.op)
  const op = h('select', {class: 'lnk osel', 'aria-label': 'Operator'}, ops.map(o => new Option(FX.opLabel(o), o)))
  op.value = c.op
  op.onchange = () => {
    const before = FX.valueKind(c.op, a)
    c.op = op.value; c.raw = false; c.invalid = false
    if (FX.valueKind(c.op, a) !== before) Object.assign(c, {values: [], names: [], types: []})
    focusNext = c
    changed()
  }
  const value = valueEditor(c, a, entity)
  if (c === focusNext) (value.matches('input,select,button') ? value : value.querySelector('input,select,button') || op).dataset.focus = '1'
  row.append(menu, field, op, h('span', {class: 'vcell'}, value), delBtn(`Delete ${a?.label || c.attr} condition`, () => { remove(parent, c); changed() }))
  return row
}
function groupBlock(g, parent, entity, links) {
  const name = g.type === 'and' ? 'And' : 'Or'
  const menu = rowMenu(`Options for ${name} group`, () => [
    {label: g.selected ? 'Deselect Group' : 'Select Group', icon: 'selectrow', onClick: () => { g.selected = !g.selected; renderCriteria() }},
    {label: 'Ungroup', onClick: () => { parent.items.splice(parent.items.indexOf(g), 1, ...g.items); changed() }},
    {label: g.type === 'and' ? 'Change to OR Group' : 'Change to AND Group', onClick: () => { g.type = g.type === 'and' ? 'or' : 'and'; changed() }},
    {label: 'Add Clause', onClick: () => { g.adding = true; focusNext = g; renderCriteria() }},
    '-', {label: 'Delete', icon: 'delete', onClick: () => { remove(parent, g); changed() }}])
  return h('div', {class: 'cgroup ' + g.type + (g.selected ? ' sel' : '')},
    h('div', {class: 'ghead'}, menu, h('span', {class: 'glabel'}, name), delBtn(`Delete ${name} group`, () => { remove(parent, g); changed() })),
    h('div', {class: 'gbody'}, items(g, entity, links), g.adding && selectRow(entity, g, links, g === focusNext)))
}
function linkBlock(l, parent, siblings) {
  const name = linkLabel(l, parent)
  const menu = rowMenu(`Options for ${name}`, () => [{label: 'Delete', icon: 'delete', onClick: () => { siblings.splice(siblings.indexOf(l), 1); changed() }}])
  return h('div', {class: 'clink'}, h('div', {class: 'lhead'}, menu, h('span', {class: 'lname'}, name), delBtn(`Delete ${name}`, () => { siblings.splice(siblings.indexOf(l), 1); changed() })),
    h('div', {class: 'lbody'}, items(l.filter, l.name, l.links), l.links.map(x => linkBlock(x, l.name, l.links)), selectRow(l.name, l.filter, l.links)))
}
function selectRow(entity, g, links, focus) {
  const s = fieldPicker(entity, null, {placeholder: 'Select', label: `Add a condition for ${entPlural(entity)}`, focus, cls: 'selnew', onPick: v => {
    g.adding = false
    if (v.startsWith('r:')) { const r = relSync.get(entity)?.find(x => x.key === v.slice(2)); return r && addLink(r, links) }
    const a = attrOf(entity, v.slice(2))
    if (!a) return
    loadOptions(entity, a)
    const c = {kind: 'cond', attr: a.key, op: FX.defaultOp(a), values: []}
    g.items.push(c)
    focusNext = c
    changed()
  }})
  return h('div', {class: 'crow newrow'}, h('span', {class: 'rowgap'}), s)
}

function valueEditor(c, a, entity) {
  c.values ||= []
  const kind = FX.valueKind(c.op, a)
  const set = (i, v) => { c.values[i] = v; c.invalid = false }
  const text = (i, extra = {}) => h('input', {class: 'val', placeholder: 'Enter Value', 'aria-label': 'Value', value: c.values[i] ?? '', oninput: e => set(i, e.target.value), ...extra})
  switch (kind) {
    case 'none': return h('span', {class: 'vnone'})
    case 'date': return text(0, {type: 'date', value: String(c.values[0] ?? '').slice(0, 10)})
    case 'x': return text(0, {type: 'number', min: '1', step: '1', class: 'val short'})
    case 'year': return text(0, {type: 'number', min: '1900', max: '2200', class: 'val short'})
    case 'period': return text(0, {type: 'number', min: '1', max: '12', class: 'val short'})
    case 'periodyear': return h('span', {class: 'pair'}, text(0, {type: 'number', min: '1', max: '12', class: 'val short', placeholder: 'Period', 'aria-label': 'Fiscal period'}),
      text(1, {type: 'number', min: '1900', max: '2200', class: 'val short', placeholder: 'Year', 'aria-label': 'Fiscal year'}))
    case 'number': return text(0, {inputmode: 'decimal'})
    case 'lookup': return lookupEditor(c, a)
    case 'options': return optionsEditor(c, a, entity)
    case 'bool': {
      const s = h('select', {class: 'val', 'aria-label': 'Value', onchange: e => set(0, e.target.value)}, h('option', {value: '', disabled: true}, 'Enter Value'),
        (optsOf(entity, a) || [{value: '0', label: 'No'}, {value: '1', label: 'Yes'}]).map(o => new Option(o.label, o.value)))
      s.value = String(c.values[0] ?? '') === 'true' ? '1' : String(c.values[0] ?? '') === 'false' ? '0' : String(c.values[0] ?? '')
      if (a && !optsOf(entity, a)) options(entity, a).then(m => (m.get(a.key) || []).forEach(o => { const x = [...s.options].find(y => y.value === o.value); if (x) x.textContent = o.label })).catch(() => {})
      return s
    }
    default: return text(0)
  }
}
function lookupEditor(c, a) {
  c.names ||= []; c.types ||= []
  const box = h('span', {class: 'lkval'})
  const warm = () => { for (const t of a.targets) if (ents.has(t)) { viewsFor(t).catch(() => {}); attrs(t).catch(() => {}) } }
  box.addEventListener('pointerenter', warm, {once: true})
  box.addEventListener('focusin', warm, {once: true})
  const take = list => { c.values = list.map(x => x.id); c.names = list.map(x => x.name); c.types = list.map(x => x.type); c.invalid = false; draw() }
  async function pick(search = '') {
    const r = await lookupDialog({targets: a.targets, multi: true, search, selected: c.values.map((id, i) => ({id, name: c.names[i] || id, type: c.types[i] || ''}))})
    if (r) take(r)
  }
  function draw() {
    const input = h('input', {class: 'lkin', placeholder: c.values.length ? '' : 'Enter Value', 'aria-label': `Look up ${a.label}`})
    input.onkeydown = async e => {
      if (e.key !== 'Enter') return
      e.preventDefault()
      const t = input.value.trim()
      if (!t) return pick()
      const found = await quickFind(a.targets, t).catch(() => [])
      const known = c.values.map((id, i) => ({id, name: c.names[i], type: c.types[i]}))
      if (found.length === 1) { take([...known, found[0]]); box.querySelector('.lkin')?.focus() }
      else pick(t)
    }
    box.replaceChildren(...c.values.map((id, i) => h('span', {class: 'chip'}, h('span', {class: 'cname', title: c.names[i] || id}, c.names[i] || id),
      h('button', {type: 'button', class: 'cx', 'aria-label': `Remove ${c.names[i] || id}`, onclick: () => { for (const k of ['values', 'names', 'types']) c[k].splice(i, 1); draw() }}, '×'))),
    input, h('button', {type: 'button', class: 'lkbtn', title: 'Look Up Records', 'aria-label': `Look up ${a.label}`, onclick: () => pick()}, icon('lookup')))
  }
  draw()
  return box
}
async function quickFind(targets, text) {
  const out = []
  for (const t of targets) {
    const e = ents.get(t)
    if (!e?.name) continue
    const xml = `<fetch count="3"><entity name="${e.key}"><attribute name="${e.id}" /><attribute name="${e.name}" /><filter><condition attribute="${e.name}" operator="like" value="${FX.esc(text.replace(/[[%_]/g, m => '[' + m + ']'))}%" /></filter></entity></fetch>`
    const d = await api(`${e.set}?fetchXml=${encodeURIComponent(xml)}`)
    out.push(...d.value.map(r => ({id: r[e.id], name: r[e.name], type: t})))
  }
  return out
}
function optionsEditor(c, a, entity) {
  const opts = optsOf(entity, a)
  const text = c.values.map(v => opts?.find(o => o.value === String(v))?.label ?? v).join('; ')
  return h('button', {type: 'button', class: 'optval' + (text ? '' : ' empty'), title: text || 'Select values', 'aria-label': `${a?.label || c.attr} values: ${text || 'none'}`, onclick: async () => {
    const list = opts || (await options(entity, a)).get(a.key) || []
    const r = await selectValues(list, c.values.map(String), a.label)
    if (r) { c.values = r; c.invalid = false; changed() }
  }}, h('span', {}, text || 'Enter Value'), h('span', {class: 'ellipsis', 'aria-hidden': 'true'}, '…'))
}
function valueText(c, entity) {
  const a = attrOf(entity, c.attr), kind = FX.valueKind(c.op, a)
  if (kind === 'none') return ''
  if (kind === 'lookup') return c.values.map((v, i) => c.names?.[i] || v).join('; ')
  if (kind === 'options' || kind === 'bool') { const o = a && optsOf(entity, a); return c.values.map(v => o?.find(x => x.value === String(v === true ? 1 : v === false ? 0 : v))?.label ?? v).join('; ') }
  if (kind === 'date' && c.values[0]) { const v = String(c.values[0]); const d = new Date(v.length === 10 ? v + 'T00:00:00' : v); return isNaN(d) ? v : d.toLocaleDateString() }
  if (kind === 'periodyear') return c.values.join(', ')
  return c.values[0] ?? ''
}
function summary() {
  const cond = (c, e) => h('div', {class: 'srow'}, h('span', {class: 'sf'}, attrOf(e, c.attr)?.label || c.attr), h('span', {class: 'so'}, FX.opLabel(c.op)), h('span', {class: 'sv'}, valueText(c, e)))
  const group = (g, e) => g.items.map(i => i.kind === 'group' ? h('div', {class: 'sgroup'}, h('div', {class: 'sglabel'}, i.type === 'and' ? 'And' : 'Or'), h('div', {class: 'sgbody'}, group(i, e))) : cond(i, e))
  const link = (l, p) => h('div', {class: 'slink'}, h('div', {class: 'slname'}, linkLabel(l, p)), h('div', {class: 'slbody'}, group(l.filter, l.name), l.links.map(x => link(x, l.name))))
  const out = h('div', {class: 'summary'}, group(S.q.filter, S.q.entity), S.q.links.map(l => link(l, S.q.entity)))
  if (!out.childElementCount) out.append(h('p', {class: 'hint'}, 'This view has no criteria. Choose Details to add some.'))
  return out
}
function groupSelected(type) {
  if (!S.details) { S.details = true; renderCriteria() }
  const found = []
  walkGroups(S.q, g => { for (const i of g.items) if (i.selected) found.push({g, i}) })
  if (found.length < 2 || new Set(found.map(f => f.g)).size > 1) {
    notify(`Select two or more rows in the same group, then choose Group ${type.toUpperCase()}. To select a row, open the arrow beside it and choose Select Row.`)
    return
  }
  const g = found[0].g, at = g.items.indexOf(found[0].i), moved = found.map(f => f.i)
  moved.forEach(i => i.selected = false)
  g.items = g.items.filter(i => !moved.includes(i))
  g.items.splice(at, 0, {kind: 'group', type, items: moved})
  changed()
}
function validate() {
  let first = null
  walkConds(S.q, (c, e) => {
    c.invalid = false
    const a = attrOf(e, c.attr), kind = FX.valueKind(c.op, a), label = a?.label || c.attr
    if (kind === 'none') return
    const v = String(c.values?.[0] ?? '').trim(), whole = x => /^\d+$/.test(String(x ?? '').trim())
    let problem = null
    if (kind === 'lookup' || kind === 'options') problem = c.values?.length ? null : `Choose at least one value for ${label}.`
    else if (kind === 'periodyear') problem = whole(c.values[0]) && whole(c.values[1]) ? null : `Enter a fiscal period and year for ${label}.`
    else if (!v) problem = `Enter a value for ${label}.`
    else if (kind === 'number' && !Number.isFinite(Number(v))) problem = `Enter a number for ${label}, without commas or currency symbols.`
    else if (['x', 'year', 'period'].includes(kind) && !whole(v)) problem = `Enter a whole number for ${label}.`
    if (problem) { c.invalid = true; first ||= {c, problem} }
  })
  if (!first) return true
  S.details = true
  showScreen('query')
  focusNext = first.c
  renderCriteria()
  $('#filters .crow.invalid .val, #filters .crow.invalid .lkin, #filters .crow.invalid .optval')?.focus()
  notify(first.problem, {kind: 'error'})
  return false
}

// ---------- Screens ----------
// The content area shows the query, results or saved views. The ribbon shows Advanced Find or the contextual list tab.
function showScreen(name) {
  S.screen = name
  closeMenu()
  $('#query-screen').hidden = name !== 'query'
  $('#results-screen').hidden = name !== 'results'
  $('#saved-screen').hidden = name !== 'saved'
  $('#ctx').hidden = name === 'query'
  $('#ctxtab').textContent = name === 'results' ? S.ent.plural : 'Saved Views'
  showRibbon(name === 'query' ? 'find' : 'ctx')
}
function showRibbon(tab) {
  closeMenu()
  const find = tab === 'find'
  $('#rb-find').hidden = !find
  $('#rb-results').hidden = find || S.screen !== 'results'
  $('#rb-saved').hidden = find || S.screen !== 'saved'
  $('#find').classList.toggle('active', find)
  $('#find').setAttribute('aria-selected', String(find))
  $('#ctxtab').classList.toggle('active', !find)
  $('#ctxtab').setAttribute('aria-selected', String(!find))
  $('#query').classList.toggle('current', S.screen === 'query')
}
function renderQuery() {
  fillLookFor()
  syncViewPicker()
  able('update', S.view.kind !== 'user', 'Open one of your saved views to save changes to it, or choose Save As.')
  able('props', S.view.kind !== 'user', 'Open one of your saved views to change its name or description.')
  document.title = (S.view.name ? S.view.name + ' - ' : '') + 'Advanced Find'
  renderCriteria()
}
function say(e) { notify(e.message, {kind: 'error'}) }
function guarded(fn) { return (...args) => { try { const r = fn(...args); r?.catch?.(say) } catch (e) { say(e) } } }
function recordUrl(entity, id) { return `${originUrl}/main.aspx?etn=${encodeURIComponent(entity)}&id=${encodeURIComponent(id)}&pagetype=entityrecord` }
function viewUrl(entity, id) { return `${originUrl}/main.aspx?etn=${encodeURIComponent(entity)}&pagetype=entitylist&viewid=${encodeURIComponent(id)}&viewtype=4230` }
function openUrl(url) {
  if (demo) throw Error('Sample data has no Dynamics 365 environment to open. Sign in to open records.')
  window.open(url, '_blank', 'noopener')
}
const openRecord = (entity, id) => openUrl(recordUrl(entity, id))
const openNew = entity => openUrl(`${originUrl}/main.aspx?etn=${encodeURIComponent(entity)}&pagetype=entityrecord`)
async function copyLinks(urls) {
  if (demo) throw Error('Sample data has no links to copy. Sign in to copy links.')
  await navigator.clipboard.writeText(urls.join('\n'))
  notify(urls.length === 1 ? 'Link copied.' : `${urls.length} links copied.`)
}
function emailLinks(list) {
  if (demo) throw Error('Sample data has no links to send. Sign in to email links.')
  const body = list.map(x => `${x.name}\n<${x.url}>`).join('\n\n')
  location.href = `mailto:?subject=${encodeURIComponent(list.length === 1 ? list[0].name : `${list.length} links`)}&body=${encodeURIComponent(body)}`
}
async function bulk(ids, verb, fn) {
  const errors = []
  await busy(`${verb}…`, async () => {
    let i = 0
    for (const id of ids) {
      if (ids.length > 1) notify(`${verb} ${++i} of ${ids.length}…`, {kind: 'busy'})
      try { await fn(id) } catch (e) { errors.push(e.message) }
    }
  })
  return errors
}
function report(errors, count, done) {
  if (!errors.length) return notify(count === 1 ? `1 record ${done}.` : `${count} records ${done}.`)
  notify(`${count - errors.length} of ${count} ${done}. ${errors[0]}`, {kind: 'error'})
}

// ---------- Edit in Grid ----------
// Cells of updatable columns become editors. Changes are kept per record and sent with one PATCH per record when
// you choose Save. Related-table columns, the record ID, status, owner and multi-select choices stay read-only.
const EDITABLE = new Set(['String', 'Memo', 'Integer', 'BigInt', 'Decimal', 'Double', 'Money', 'DateTime', 'Picklist', 'Boolean', 'Lookup', 'Customer'])
function editKind(c) {
  if (c.name.includes('.')) return null
  const a = attrOf(S.ent.key, c.name)
  return a && a.upd && c.name !== S.ent.id && EDITABLE.has(a.type) ? a.type : null
}
function editMeta(k) {
  return cached(caches.edit, k, async () => {
    const base = `EntityDefinitions(LogicalName='${k}')`
    const [dt, m1] = await Promise.all([
      api(base + '/Attributes/Microsoft.Dynamics.CRM.DateTimeAttributeMetadata?$select=LogicalName,Format,DateTimeBehavior').catch(() => ({value: []})),
      api(base + '/ManyToOneRelationships?$select=ReferencingAttribute,ReferencedEntity,ReferencingEntityNavigationPropertyName')])
    return {
      dates: new Map(dt.value.map(a => [a.LogicalName, {dateOnly: a.Format === 'DateOnly', behavior: a.DateTimeBehavior?.Value || 'UserLocal'}])),
      nav: new Map(m1.value.map(r => [r.ReferencingAttribute + '|' + r.ReferencedEntity, r.ReferencingEntityNavigationPropertyName]))}
  })
}
const pad2 = n => String(n).padStart(2, '0')
const localDate = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
// Dataverse value -> what the editor shows
function editText(a, raw, date) {
  if (raw == null || raw === '') return ''
  if (a.type === 'Boolean') return raw ? '1' : '0'
  if (a.type !== 'DateTime') return String(raw)
  if (date.behavior === 'DateOnly') return String(raw).slice(0, 10)
  if (date.behavior === 'TimeZoneIndependent') return String(raw).slice(0, date.dateOnly ? 10 : 16)
  const d = new Date(raw)
  return date.dateOnly ? localDate(d) : `${localDate(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}
// What the editor shows -> the value sent to Dataverse. Throws a message naming the column when it can't be read.
function editValue(a, text, date) {
  const t = String(text ?? '').trim()
  if (!t) return null
  switch (a.type) {
    case 'String': case 'Memo': return String(text)
    case 'Boolean': return t === '1'
    case 'Picklist': return Number(t)
    case 'Integer': case 'BigInt': {
      const n = Number(t.replace(/[\s,]/g, ''))
      if (!Number.isInteger(n)) throw Error(`Enter a whole number for ${a.label}, without commas or currency symbols.`)
      return n
    }
    case 'Decimal': case 'Double': case 'Money': {
      const n = Number(t.replace(/[\s,]/g, ''))
      if (!Number.isFinite(n)) throw Error(`Enter a number for ${a.label}, without currency symbols.`)
      return n
    }
    case 'DateTime': {
      if (date.behavior === 'DateOnly') return t.slice(0, 10)
      if (date.behavior === 'TimeZoneIndependent') return date.dateOnly ? t + 'T00:00:00Z' : t + ':00Z'
      const d = new Date(date.dateOnly ? t + 'T00:00' : t)
      if (isNaN(d)) throw Error(`Enter a date for ${a.label}.`)
      return d.toISOString().replace(/\.\d+Z$/, 'Z')
    }
  }
  return t
}
function editCell(r, c, v) {
  const e = S.ent, a = attrOf(e.key, c.name), id = r[e.id], meta = caches.edit.get(e.key)?.done
  const date = meta?.dates.get(a.key) || {dateOnly: false, behavior: 'UserLocal'}
  const lookup = LOOKUPS.has(a.type)
  const original = lookup ? (v.raw ? {id: v.raw, name: v.text, type: v.entity} : null) : editText(a, v.raw, date)
  const td = h('td', {class: 'ecell'})
  const pending = () => S.edit.changes.get(id)?.get(a.key)
  const same = (x, y) => lookup ? (x?.id || null) === (y?.id || null) : String(x ?? '') === String(y ?? '')
  function set(value) {
    let row = S.edit.changes.get(id)
    if (same(value, original)) { row?.delete(a.key); if (row && !row.size) S.edit.changes.delete(id) }
    else { if (!row) S.edit.changes.set(id, row = new Map()); row.set(a.key, value) }
    td.classList.toggle('dirty', S.edit.changes.get(id)?.has(a.key) || false)
    td.title = td.classList.contains('dirty') ? `Changed. Was: ${lookup ? original?.name || '(empty)' : v.text || '(empty)'}. Press Esc to undo.` : ''
    editRibbon()
    resultStatus()
  }
  const current = S.edit.changes.get(id)?.has(a.key) ? pending() : original
  let ed
  if (lookup) {
    const name = h('span', {class: 'elkname'})
    const show = x => { name.textContent = x?.name || ''; name.title = x?.name || ''; clear.hidden = !x; ed?.classList.toggle('empty', !x) }
    const pick = h('button', {type: 'button', class: 'elkbtn', 'aria-label': `Look up ${a.label}`, title: `Look up ${a.label}`, onclick: guarded(async () => {
      const [x] = await lookupDialog({targets: a.targets, multi: false, allowNew: false}) || []
      if (x) { show(x); set(x) }
    })}, icon('lookup'))
    const clear = h('button', {type: 'button', class: 'elkclear', 'aria-label': `Clear ${a.label}`, title: `Clear ${a.label}`, onclick: () => { show(null); set(null) }}, '×')
    ed = h('span', {class: 'elk', tabindex: '-1', dataset: {undo: '1'}}, name, clear, pick)
    ed.undo = () => { show(original); set(original) }
    show(current)
  } else if (a.type === 'Picklist' || a.type === 'Boolean') {
    const opts = optSync.get(e.key + '|' + a.type)?.get(a.key) || []
    ed = h('select', {'aria-label': a.label}, a.type === 'Picklist' ? new Option('', '') : null, opts.map(o => new Option(o.label, o.value)))
    if (current && !opts.some(o => o.value === current)) ed.append(new Option(v.text || current, current))
    ed.value = current ?? ''
    ed.onchange = () => set(ed.value)
    ed.undo = () => { ed.value = original ?? ''; set(original) }
  } else {
    const type = a.type === 'DateTime' ? (date.dateOnly ? 'date' : 'datetime-local') : 'text'
    const numeric = ['Integer', 'BigInt', 'Decimal', 'Double', 'Money'].includes(a.type)
    ed = h('input', {type, 'aria-label': a.label, inputmode: numeric ? 'decimal' : null, spellcheck: 'false'})
    ed.value = current ?? ''
    ed.oninput = () => set(ed.value)
    ed.undo = () => { ed.value = original ?? ''; set(original); if (numeric && document.activeElement !== ed) ed.value = v.text }
    // Numbers read as they do in the grid ($1,250,000.00) until you click into the cell
    if (numeric) {
      const changed = () => S.edit.changes.get(id)?.has(a.key)
      if (!changed()) ed.value = v.text
      ed.onfocus = () => { if (!changed()) { ed.value = original ?? ''; ed.select() } }
      ed.onblur = () => { if (!changed()) ed.value = v.text }
    }
  }
  ed.classList.add('editor')
  td.append(ed)
  if (S.edit.changes.get(id)?.has(a.key)) { td.classList.add('dirty'); td.title = `Changed. Was: ${lookup ? original?.name || '(empty)' : v.text || '(empty)'}. Press Esc to undo.` }
  return td
}
// Enter moves down a row, like a spreadsheet; Esc puts the cell back the way it was.
function editKeys(ev) {
  const cell = ev.target.closest('td.ecell')
  if (!cell) return
  const ed = cell.querySelector('.editor')
  if (ev.key === 'Escape' && cell.classList.contains('dirty')) { ev.preventDefault(); ev.stopPropagation(); ed.undo(); return }
  if (ev.key !== 'Enter' || ev.target.tagName === 'BUTTON' || ev.ctrlKey || ev.metaKey) return
  ev.preventDefault()
  const tr = cell.parentElement, next = (ev.shiftKey ? tr.previousElementSibling : tr.nextElementSibling)?.cells[cell.cellIndex]
  ;(next?.querySelector('input,select,button.elkbtn'))?.focus()
}
function editRibbon() {
  const n = S.edit.changes.size
  for (const box of document.querySelectorAll('.editgrid')) box.checked = S.edit.on
  able('r-save', !n, S.edit.on ? 'Change a value in the results first.' : 'Turn on Edit in Grid and change a value first.')
  able('r-discard', !n, 'There are no unsaved changes.')
  $('#r-save span').textContent = n ? `Save Changes (${n})` : 'Save Changes'
}
async function leaveEdits() {
  const n = S.edit.changes.size
  if (!n) return true
  const ok = await confirmBox('Unsaved Changes', `${n === 1 ? '1 record has' : n + ' records have'} changes that haven't been saved. Discard them?`, 'Discard Changes')
  if (ok) { S.edit.changes.clear(); S.edit.errors.clear(); editRibbon() }
  return ok
}
// Date formats, lookup navigation names and choice labels the editors need, loaded once per table
async function prepareEdit() {
  if (!S.edit.on || !S.ent) return
  const m = await editMeta(S.ent.key)
  caches.edit.get(S.ent.key).done = m
  await Promise.all(S.q.columns.map(c => { const a = !c.name.includes('.') && attrOf(S.ent.key, c.name); return a && loadOptions(S.ent.key, a) }))
}
async function setEditing(on) {
  if (!on && !await leaveEdits()) return editRibbon()
  S.edit.on = on
  try { localStorage.setItem('editgrid', on ? '1' : '') } catch {}
  if (on && S.ent) await busy('Loading…', prepareEdit)
  editRibbon()
  if (S.screen === 'results') renderResults()
  if (on && S.screen === 'results' && !document.querySelector('#grid td.ecell')) notify('None of the columns in this view can be edited here. Related-table columns, status, owner and the record ID are read-only.')
}
async function saveEdits() {
  const e = S.ent, meta = await editMeta(e.key)
  const jobs = []
  S.edit.errors.clear()
  for (const [id, row] of S.edit.changes) {
    const body = {}, unbind = []
    try {
      for (const [k, value] of row) {
        const a = attrOf(e.key, k)
        if (LOOKUPS.has(a.type)) {
          if (value) {
            const nav = meta.nav.get(k + '|' + value.type) || (a.targets.length === 1 && meta.nav.get(k + '|' + a.targets[0]))
            if (!nav) throw Error(`${a.label} can't be changed here.`)
            body[nav + '@odata.bind'] = `/${ents.get(value.type).set}(${value.id})`
          } else for (const t of a.targets) { const nav = meta.nav.get(k + '|' + t); if (nav) unbind.push(nav) }
        } else body[k] = editValue(a, value, meta.dates.get(k) || {dateOnly: false, behavior: 'UserLocal'})
      }
      jobs.push({id, body, unbind})
    } catch (err) { S.edit.errors.set(id, err.message) }
  }
  if (S.edit.errors.size) { renderResults(); throw Error([...S.edit.errors.values()][0]) }
  const errors = await bulk(jobs.map(j => j.id), 'Saving', async id => {
    const j = jobs.find(x => x.id === id)
    try {
      if (Object.keys(j.body).length) await api(`${e.set}(${id})`, {method: 'PATCH', body: j.body, headers: {'If-Match': '*'}})
      for (const nav of j.unbind) await api(`${e.set}(${id})/${nav}/$ref`, {method: 'DELETE'}).catch(err => { if (!/not found|does not exist/i.test(err.message)) throw err })
      S.edit.changes.delete(id)
    } catch (err) { S.edit.errors.set(id, err.message); throw err }
  })
  editRibbon()
  await runQuery(S.res.page, {keep: true})
  report(errors, jobs.length, 'saved')
}

// ---------- Results ----------
async function runQuery(page = 1, {keep = false} = {}) {
  if (!validate()) return
  if (!keep && !await leaveEdits()) return
  showScreen('results')
  $('#restitle').textContent = S.ent.plural + (S.view.name ? ': ' + S.view.name : '')
  await busy('Loading…', async () => {
    const xml = FX.build(S.q, {id: S.ent.id, count: PAGE, page, total: true, extra: letterFilter(), attr: attrOf})
    const d = await api(S.ent.set + '?fetchXml=' + encodeURIComponent(xml))
    Object.assign(S.res, {page, rows: d.value, more: d[MORE] ?? d.value.length === PAGE, total: d[TOTAL] ?? -1, over: Boolean(d[OVER]), sel: new Set()})
    await prepareEdit()
    renderResults()
  })
}
function letterFilter() {
  const l = S.res.letter
  return l && S.ent.name ? [{kind: 'cond', attr: S.ent.name, op: 'like', raw: true, values: [l === '#' ? '[0-9]%' : l + '%']}] : []
}
function cellValue(r, c) {
  let key = c.name
  if (!c.name.includes('.') && (LOOKUPS.has(attrOf(S.q.entity, c.name)?.type) || !(key in r) && ('_' + key + '_value') in r)) key = '_' + c.name + '_value'
  const raw = r[key], entity = r[key + LNK]
  const text = r[key + FVK] ?? (raw == null ? '' : typeof raw === 'boolean' ? (raw ? 'Yes' : 'No') : String(raw))
  return {text, raw, id: entity ? raw : null, entity}
}
const isPrimary = (c, i) => c.name === S.ent.name || i === 0 && !S.q.columns.some(x => x.name === S.ent.name)
// Column edges in the header can be dragged to resize, double-clicked to fit the content, or moved with the arrow keys.
function gridTable({cols, rows, idOf, sel, label, onSort, sortState, cell, onOpen, onChange, refresh, onResize}) {
  const t = h('table', {class: 'grid', 'aria-label': label})
  const colEls = cols.map(c => h('col', {style: `width:${c.width || 100}px`}))
  const fitTable = () => { t.style.minWidth = 34 + cols.reduce((s, c) => s + (c.width || 100), 0) + 40 + 'px' }
  fitTable()
  t.append(h('colgroup', {}, h('col', {style: 'width:34px'}), colEls, h('col', {})))
  const setWidth = (i, w, grip) => {
    w = Math.max(40, Math.min(1200, Math.round(w)))
    cols[i].width = w
    colEls[i].style.width = w + 'px'
    grip.setAttribute('aria-valuenow', String(w))
    fitTable()
  }
  const done = i => onResize?.(cols[i], cols[i].width)
  function grip(c, i) {
    const g = h('span', {class: 'grip', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', 'aria-label': `Resize ${c.label} column`,
      'aria-valuemin': '40', 'aria-valuemax': '1200', 'aria-valuenow': String(c.width || 100), title: 'Drag to resize. Double-click to fit.'})
    g.onpointerdown = e => {
      if (e.button !== 0) return
      e.preventDefault()
      const x = e.clientX, start = cols[i].width || 100
      g.setPointerCapture(e.pointerId)
      g.classList.add('active')
      document.body.classList.add('resizing')
      g.onpointermove = ev => setWidth(i, start + ev.clientX - x, g)
      g.onpointerup = g.onpointercancel = () => {
        g.onpointermove = g.onpointerup = g.onpointercancel = null
        g.classList.remove('active')
        document.body.classList.remove('resizing')
        done(i)
      }
    }
    g.onclick = e => e.stopPropagation()
    g.ondblclick = e => {
      e.stopPropagation()
      const range = document.createRange()
      let w = 60
      for (const row of t.rows) {
        const td = row.cells[i + 1]
        if (!td) continue
        const content = td.querySelector('.ctext') || td
        range.selectNodeContents(content)
        w = Math.max(w, range.getBoundingClientRect().width + (content === td ? 18 : 40))
      }
      setWidth(i, w, g)
      done(i)
    }
    g.onkeydown = e => {
      const step = e.shiftKey ? 50 : 10
      if (e.key === 'ArrowRight') setWidth(i, (cols[i].width || 100) + step, g)
      else if (e.key === 'ArrowLeft') setWidth(i, (cols[i].width || 100) - step, g)
      else if (e.key === 'Enter') return g.ondblclick(e)
      else return
      e.preventDefault()
      done(i)
    }
    return g
  }
  const all = h('input', {type: 'checkbox', 'aria-label': 'Select all rows', checked: rows.length > 0 && sel.size === rows.length})
  all.indeterminate = sel.size > 0 && sel.size < rows.length
  all.disabled = !rows.length
  all.onchange = () => { sel.clear(); if (all.checked) rows.forEach(r => sel.add(idOf(r))); sync() }
  t.append(h('thead', {}, h('tr', {}, h('th', {class: 'chk'}, all), cols.map((c, i) => {
    const s = sortState(c)
    return h('th', {'aria-sort': s ? (s === 'asc' ? 'ascending' : 'descending') : null}, h('button', {type: 'button', class: 'colhead', disabled: !onSort || c.noSort, title: c.label, onclick: () => onSort(c)},
      h('span', {class: 'ctext'}, c.label), s && h('span', {class: 'arrow', 'aria-hidden': 'true'}, s === 'asc' ? '↑' : '↓')), grip(c, i))
  }), h('th', {class: 'filler'}, refresh && h('button', {type: 'button', class: 'refresh', title: 'Refresh list', 'aria-label': 'Refresh list', onclick: refresh}, icon('refresh'))))))
  const body = h('tbody')
  for (const r of rows) {
    const id = idOf(r)
    const box = h('input', {type: 'checkbox', 'aria-label': 'Select row', checked: sel.has(id), onchange: () => { box.checked ? sel.add(id) : sel.delete(id); sync() }})
    const tr = h('tr', {dataset: {id}}, h('td', {class: 'chk'}, box), cols.map((c, i) => cell(r, c, i)), h('td', {class: 'filler'}))
    tr.onclick = e => { if (e.target.closest('a,input,button,select')) return; sel.clear(); sel.add(id); sync() }
    tr.ondblclick = e => { if (!e.target.closest('a,input,button,select')) onOpen?.(r) }
    body.append(tr)
  }
  t.append(body)
  function sync() {
    for (const tr of body.rows) { const on = sel.has(tr.dataset.id); tr.classList.toggle('sel', on); tr.querySelector('input').checked = on }
    all.checked = rows.length > 0 && sel.size === rows.length
    all.indeterminate = sel.size > 0 && sel.size < rows.length
    onChange()
  }
  sync()
  return t
}
function renderResults() {
  const R = S.res, e = S.ent
  const cols = S.q.columns.map(c => ({...c, label: colLabel(c), noSort: c.name.includes('.')}))
  const link = (text, fn) => h('a', {href: '#', onclick: ev => { ev.preventDefault(); guarded(fn)() }}, text)
  const t = gridTable({cols, rows: R.rows, idOf: r => r[e.id], sel: R.sel, label: e.plural,
    sortState: c => S.q.orders[0]?.attr === c.name ? (S.q.orders[0].desc ? 'desc' : 'asc') : null,
    onSort: c => { const cur = S.q.orders[0]; S.q.orders = [{attr: c.name, desc: cur?.attr === c.name ? !cur.desc : false}]; runQuery(1) },
    cell: (r, c, i) => {
      const v = cellValue(r, c), td = h('td', {title: v.text})
      if (S.edit.on && editKind(c)) return editCell(r, c, v)
      if (isPrimary(c, i)) td.append(link(v.text || '(No Name)', () => openRecord(e.key, r[e.id])))
      else if (v.id && v.entity) td.append(link(v.text, () => openRecord(v.entity, v.id)))
      else td.textContent = v.text
      return td
    },
    onOpen: r => guarded(openRecord)(e.key, r[e.id]),
    onChange: () => { resultStatus(); recordRibbon() },
    onResize: (c, w) => { const col = S.q.columns.find(x => x.name === c.name); if (col) col.width = w },
    refresh: () => runQuery(R.page)})
  t.classList.toggle('editing', S.edit.on)
  for (const tr of t.tBodies[0].rows) {
    const err = S.edit.errors.get(tr.dataset.id)
    tr.classList.toggle('rowerr', Boolean(err))
    if (err) tr.title = err
  }
  if (S.edit.on) t.addEventListener('keydown', editKeys)
  $('#grid').replaceChildren(t, ...(R.rows.length ? [] : [h('p', {class: 'empty'}, `No ${e.label} records are available in this view.`)]))
  const letters = ['All', '#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
  const jump = h('div', {class: 'jump', role: 'group', 'aria-label': 'Filter by first letter'}, letters.map(l => {
    const on = (R.letter || 'All') === l
    return h('button', {type: 'button', class: on ? 'on' : '', 'aria-pressed': String(on), onclick: () => { R.letter = l === 'All' ? '' : l; runQuery(1) }}, l)
  }))
  const pager = h('div', {class: 'pager'},
    h('button', {type: 'button', 'aria-label': 'First page', disabled: R.page === 1, onclick: () => runQuery(1)}, icon('first')),
    h('button', {type: 'button', 'aria-label': 'Previous page', disabled: R.page === 1, onclick: () => runQuery(R.page - 1)}, icon('prev')),
    h('span', {}, 'Page ' + R.page),
    h('button', {type: 'button', 'aria-label': 'Next page', disabled: !R.more, onclick: () => runQuery(R.page + 1)}, icon('next')))
  $('#gridfoot').replaceChildren(h('div', {class: 'statusrow'}, h('span', {id: 'resstatus', role: 'status'}), pager), jump)
  resultStatus()
  recordRibbon()
}
function resultStatus() {
  const R = S.res, start = R.rows.length ? (R.page - 1) * PAGE + 1 : 0, end = (R.page - 1) * PAGE + R.rows.length
  const total = R.total >= 0 ? R.total + (R.over ? '+' : '') : end + (R.more ? '+' : '')
  const el = $('#resstatus')
  const n = S.edit.changes.size
  if (el) el.textContent = `${start} - ${end} of ${total} (${R.sel.size} selected)` + (n ? `. ${n === 1 ? '1 record has' : n + ' records have'} unsaved changes.` : '')
}
function recordRibbon() {
  const n = S.res.sel.size, has = k => Boolean(attrOf(S.ent.key, k))
  const pick = n ? '' : 'Select one or more records first.', owned = attrOf(S.ent.key, 'ownerid')?.type === 'Owner'
  able('r-edit', n !== 1, n > 1 ? 'Select only one record.' : 'Select a record first.')
  able('r-activate', !n || !has('statecode'), has('statecode') ? pick : `${S.ent.plural} don't have a status.`)
  able('r-deactivate', !n || !has('statecode'), has('statecode') ? pick : `${S.ent.plural} don't have a status.`)
  able('r-delete', !n, pick)
  able('r-assign', !n || !owned, owned ? pick : `${S.ent.plural} can't be assigned.`)
  able('r-share', !n || !has('ownerid'), has('ownerid') ? pick : `${S.ent.plural} can't be shared.`)
  able('r-copylink', !n, pick)
  able('r-emaillink', !n, pick)
  able('r-workflow', !n, pick)
  able('r-export', !S.res.rows.length, 'There are no results to export.')
}
const selected = () => [...S.res.sel]
const nameOfRow = id => { const r = S.res.rows.find(x => x[S.ent.id] === id); return (r && S.ent.name && r[S.ent.name]) || S.ent.label }
async function setState(entity, ids, state, after) {
  const e = ents.get(entity), noun = ids.length === 1 ? e.label : e.plural
  const ok = state
    ? await confirmBox('Confirm Deactivation', `This action will change the status of the ${ids.length === 1 ? 'selected' : ids.length + ' selected'} ${noun} to Inactive. You can reactivate ${ids.length === 1 ? 'it' : 'them'} later.`, 'Deactivate')
    : await confirmBox('Confirm Activation', `This action will change the status of the ${ids.length === 1 ? 'selected' : ids.length + ' selected'} ${noun} to Active.`, 'Activate')
  if (!ok) return
  const body = entity === 'userquery' ? {statecode: state, statuscode: state ? 2 : 1} : {statecode: state}
  const errors = await bulk(ids, state ? 'Deactivating' : 'Activating', id => api(`${e.set}(${id})`, {method: 'PATCH', body}))
  await after()
  report(errors, ids.length, state ? 'deactivated' : 'activated')
}
async function deleteRecords(entity, ids, after) {
  const e = ents.get(entity)
  const text = ids.length === 1 ? `Do you want to delete this ${e.label}? You can't undo this action.` : `Do you want to delete these ${ids.length} ${e.plural}? You can't undo this action.`
  if (!await confirmBox('Confirm Deletion', text, 'Delete')) return
  const errors = await bulk(ids, 'Deleting', id => api(`${e.set}(${id})`, {method: 'DELETE'}))
  await after()
  report(errors, ids.length, 'deleted')
}
async function assign(entity, ids, after) {
  const e = ents.get(entity)
  const who = await assignDialog(ids.length, ids.length === 1 ? e.label : e.plural)
  if (!who) return
  const set = ents.get(who.type)?.set || (who.type === 'team' ? 'teams' : 'systemusers')
  const errors = await bulk(ids, 'Assigning', id => api(`${e.set}(${id})`, {method: 'PATCH', body: {'ownerid@odata.bind': `/${set}(${who.id})`}}))
  await after()
  report(errors, ids.length, 'assigned')
}
async function runWorkflow(ids) {
  const e = S.ent
  const fetchxml = `<fetch version="1.0" mapping="logical"><entity name="workflow"><attribute name="name" /><attribute name="workflowid" /><attribute name="modifiedon" /><order attribute="name" descending="false" /><filter type="and">` +
    `<condition attribute="primaryentity" operator="eq" value="${e.otc ?? e.key}" /><condition attribute="type" operator="eq" value="1" /><condition attribute="category" operator="eq" value="0" />` +
    `<condition attribute="ondemand" operator="eq" value="1" /><condition attribute="statecode" operator="eq" value="1" /></filter></entity></fetch>`
  const pick = await lookupDialog({targets: ['workflow'], multi: false, title: 'Look Up Record', allowNew: false,
    views: [{name: 'Process Lookup View', fetchxml, layoutxml: '<grid><row><cell name="name" width="300" /><cell name="modifiedon" width="150" /></row></grid>'}]})
  if (!pick?.[0]) return
  if (!await confirmBox('Confirm Application of Workflow', `Do you want to apply the workflow "${pick[0].name}" to the ${ids.length === 1 ? 'selected' : ids.length + ' selected'} ${ids.length === 1 ? e.label : e.plural}?`, 'OK')) return
  const errors = await bulk(ids, 'Starting workflow', id => api(`workflows(${pick[0].id})/Microsoft.Dynamics.CRM.ExecuteWorkflow`, {method: 'POST', body: {EntityId: id}}))
  await runQuery(S.res.page)
  if (errors.length) report(errors, ids.length, 'started')
  else notify(`The workflow was applied to ${ids.length === 1 ? '1 record' : ids.length + ' records'}. Workflows run in the background, so changes can take a moment to appear.`)
}
async function exportExcel() {
  const choices = [['page', 'Static worksheet with records from this page'], ['all', 'Static worksheet with records from all pages in the current view'], ['pivot', 'Dynamic PivotTable'], ['dynamic', 'Dynamic worksheet']]
  const body = h('div', {class: 'form radios'}, h('p', {class: 'dtext'}, 'Select the type of worksheet to export:'),
    choices.map(([v, t], i) => h('label', {class: 'radio' + (i > 1 ? ' off' : '')}, h('input', {type: 'radio', name: 'xl', value: v, checked: i === 0, disabled: i > 1}), t, i > 1 && h('span', {class: 'note'}, ' (not available in the browser)'))))
  const choice = await ask({title: 'Export Data to Excel', body, cls: 'small', buttons: [{label: 'Export', primary: true, onClick: () => body.querySelector('input:checked').value}, {label: 'Cancel', value: null}]})
  if (!choice) return
  let rows = S.res.rows
  if (choice === 'all') rows = await busy('Exporting…', async () => {
    const out = []
    for (let p = 1; ; p++) {
      notify(`Exporting page ${p}…`, {kind: 'busy'})
      const d = await api(S.ent.set + '?fetchXml=' + encodeURIComponent(FX.build(S.q, {id: S.ent.id, count: 5000, page: p, extra: letterFilter(), attr: attrOf})))
      out.push(...d.value)
      if (!d[MORE] || out.length >= EXPORT_MAX) break
    }
    return out
  })
  if (!rows) return
  const cols = S.q.columns
  const data = rows.slice(0, EXPORT_MAX).map(r => cols.map(c => { const v = cellValue(r, c); return NUMERIC.has(colType(c)) && typeof v.raw === 'number' ? v.raw : v.text }))
  const d = new Date(), stamp = `${d.getMonth() + 1}-${d.getDate()}-${String(d.getFullYear()).slice(2)} ${d.getHours() % 12 || 12}-${String(d.getMinutes()).padStart(2, '0')}-${String(d.getSeconds()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`
  download(safeName(`${S.view.name || 'Advanced Find View'} ${stamp}`) + '.xlsx', XLSX.workbook({sheet: S.ent.plural, headers: cols.map(c => colLabel(c)), rows: data, widths: cols.map(c => c.width)}))
  if (rows.length > EXPORT_MAX) notify(`Exported the first ${EXPORT_MAX.toLocaleString()} records.`)
}

// ---------- Saved Views ----------
async function openSaved(entity) {
  S.sv.entity = entity
  S.sv.sel = new Set()
  showScreen('saved')
  await loadSaved()
}
async function loadSaved() {
  $('#svtitle').replaceChildren(savedTitle())
  await busy('Loading…', async () => {
    const d = await api(`userqueries?$select=name,description,fetchxml,layoutxml,modifiedon,statecode,_ownerid_value,returnedtypecode&$filter=returnedtypecode eq '${S.sv.entity}' and statecode eq ${S.sv.state} and querytype eq 0&$orderby=name`)
    S.sv.rows = d.value
    S.sv.sel = new Set()
    renderSaved()
  })
}
function savedTitle() {
  const name = S.sv.state ? 'Inactive Saved Views' : 'Active Saved Views'
  return h('span', {class: 'svtitle'}, `${entPlural(S.sv.entity)} Saved Views: `, h('button', {type: 'button', class: 'viewsel', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: e => popup(e.currentTarget, [
    {label: 'Active Saved Views', checked: S.sv.state === 0, onClick: () => { S.sv.state = 0; loadSaved() }},
    {label: 'Inactive Saved Views', checked: S.sv.state === 1, onClick: () => { S.sv.state = 1; loadSaved() }}])}, name, icon('down', 8)))
}
function renderSaved() {
  const V = S.sv
  $('#svtitle').replaceChildren(savedTitle())
  V.widths ||= {}
  const cols = [{name: 'name', label: 'Name', width: 300}, {name: 'owner', label: 'Owner', width: 160}, {name: 'modifiedon', label: 'Last Modified On', width: 170}].map(c => ({...c, width: V.widths[c.name] || c.width}))
  const key = (r, k) => k === 'owner' ? (r['_ownerid_value' + FVK] || '').toLowerCase() : k === 'modifiedon' ? r.modifiedon || '' : (r.name || '').toLowerCase()
  const rows = V.rows.slice().sort((a, b) => (key(a, V.sort) < key(b, V.sort) ? -1 : key(a, V.sort) > key(b, V.sort) ? 1 : 0) * (V.asc ? 1 : -1))
  const link = (text, fn, cls) => h('a', {href: '#', class: cls, onclick: ev => { ev.preventDefault(); guarded(fn)() }}, text)
  const t = gridTable({cols, rows, idOf: r => r.userqueryid, sel: V.sel, label: 'Saved Views',
    sortState: c => V.sort === c.name ? (V.asc ? 'asc' : 'desc') : null,
    onSort: c => { V.asc = V.sort === c.name ? !V.asc : true; V.sort = c.name; renderSaved() },
    cell: (r, c) => {
      if (c.name === 'name') return h('td', {title: r.name}, link(r.name, () => openView(r)))
      if (c.name === 'owner') return h('td', {}, r._ownerid_value ? link(r['_ownerid_value' + FVK] || r._ownerid_value, () => openRecord(r['_ownerid_value' + LNK] || 'systemuser', r._ownerid_value), 'under') : '')
      return h('td', {}, r['modifiedon' + FVK] || (r.modifiedon ? new Date(r.modifiedon).toLocaleString() : ''))
    },
    onOpen: r => openView(r),
    onChange: () => { savedStatus(rows); savedRibbon() },
    onResize: (c, w) => { V.widths[c.name] = w }})
  $('#svgrid').replaceChildren(t, ...(rows.length ? [] : [h('p', {class: 'empty'}, `No ${S.sv.state ? 'inactive' : 'active'} saved views for ${entPlural(V.entity)}. Build a query in Advanced Find, then choose Save As.`)]))
  $('#svfoot').replaceChildren(h('div', {class: 'statusrow'}, h('span', {id: 'svstatus', role: 'status'})))
  savedStatus(rows)
  savedRibbon()
}
function savedStatus(rows) { const el = $('#svstatus'); if (el) el.textContent = `${rows.length ? 1 : 0} - ${rows.length} of ${rows.length} (${S.sv.sel.size} selected)` }
function savedRibbon() {
  const n = S.sv.sel.size, active = S.sv.state === 0
  const pick = n ? '' : 'Select one or more saved views first.'
  able('sv-default', n !== 1 || !active, !active ? 'Inactive views can\'t be the default.' : n > 1 ? 'Select only one saved view.' : 'Select a saved view first.')
  able('sv-activate', !n || active, n ? 'The selected views are already active.' : pick)
  able('sv-deactivate', !n || !active, n ? 'The selected views are already inactive.' : pick)
  for (const id of ['sv-delete', 'sv-assign', 'sv-share', 'sv-copylink', 'sv-emaillink']) able(id, !n, pick)
}
const svSelected = () => [...S.sv.sel]
const svRow = id => S.sv.rows.find(r => r.userqueryid === id)
async function afterViewChange() { caches.views.delete(S.sv.entity); await loadSaved(); if (S.ent.key === S.sv.entity) await fillViewPicker() }
function openView(r) {
  return busy('Loading…', async () => {
    await applyView(toView(r, 'user'))
    await fillViewPicker()
    showScreen('query')
    renderQuery()
  })
}

// ---------- Dialogs ----------
function tasks(list) {
  return h('div', {class: 'tasks', role: 'group', 'aria-label': 'Common Tasks'}, h('div', {class: 'thead'}, 'Common Tasks'),
    list.map(([ic, text, fn]) => h('button', {type: 'button', class: 'task', onclick: fn}, icon(ic), h('span', {}, text))))
}
const layoutCells = text => [...String(text || '').matchAll(/<cell\b[^>]*\bname="([^"]+)"/g)].map(m => m[1])
const fmt = (r, n) => r[n + FVK] ?? r[`_${n}_value${FVK}`] ?? r[n] ?? r[`_${n}_value`] ?? ''

function lookupDialog({targets, multi = true, selected = [], search = '', title = 'Look Up Records', views: custom, allowNew = true}) {
  targets = (targets || []).filter(t => ents.has(t))
  if (!targets.length) return Promise.reject(Error('The records for this column cannot be looked up.'))
  let e = ents.get(targets[0]), list = [], view = null, page = 1, rows = [], more = false, total = -1, cols = []
  let checked = new Set(), chosen = selected.slice(), chipSel = new Set(), dlg
  const widths = {}
  const n = ++modalCount
  const lookFor = h('select', {id: 'lkf' + n}, targets.map(t => new Option(entLabel(t), t)))
  const lookIn = h('select', {id: 'lki' + n})
  const q = h('input', {id: 'lks' + n, type: 'search', placeholder: 'Search for records', value: search})
  const grid = h('div', {class: 'lkgrid'}), status = h('span', {class: 'lkstatus', role: 'status'}), pager = h('span', {class: 'pager'})
  const chips = h('div', {class: 'chips', role: 'listbox', 'aria-label': 'Selected records', 'aria-multiselectable': 'true'})
  const ref = r => ({id: r[e.id], name: (e.name && r[e.name]) || r[e.id], type: e.key})
  async function loadViews() {
    if (custom) list = custom
    else {
      const [v] = await Promise.all([viewsFor(e.key).catch(() => ({lookup: [], system: []})), attrs(e.key).catch(() => null)])
      list = [...v.lookup, ...v.system]
      if (!list.length) list = [{name: `${e.label} Lookup View`, fetchxml: `<fetch><entity name="${e.key}"><attribute name="${e.id}" />${e.name ? `<attribute name="${e.name}" /><order attribute="${e.name}" />` : ''}</entity></fetch>`, layoutxml: `<grid><row><cell name="${e.name || e.id}" width="300" /></row></grid>`}]
    }
    lookIn.replaceChildren(...list.map((v, i) => new Option(v.name, String(i))))
    view = list[0]
    lookIn.value = '0'
  }
  async function run(p = 1) {
    grid.replaceChildren(h('p', {class: 'loading'}, 'Loading…'))
    try {
      await attrs(e.key)
      const doc = new DOMParser().parseFromString(view.fetchxml, 'application/xml'), f = doc.documentElement, el = f.querySelector(':scope > entity')
      f.setAttribute('count', String(PAGE)); f.setAttribute('page', String(p)); f.setAttribute('returntotalrecordcount', 'true'); f.removeAttribute('paging-cookie')
      for (const name of [e.id, e.name].filter(Boolean)) if (![...el.children].some(k => k.tagName === 'attribute' && k.getAttribute('name') === name)) {
        const at = doc.createElement('attribute'); at.setAttribute('name', name); el.prepend(at)
      }
      const term = q.value.trim()
      if (term && e.name) {
        const flt = doc.createElement('filter'), c = doc.createElement('condition')
        flt.setAttribute('type', 'and'); c.setAttribute('attribute', e.name); c.setAttribute('operator', 'like')
        c.setAttribute('value', term.includes('*') ? term.replaceAll('*', '%') : term.replace(/[[%_]/g, m => '[' + m + ']') + '%')
        flt.append(c); el.append(flt)
      }
      const d = await api(e.set + '?fetchXml=' + encodeURIComponent(new XMLSerializer().serializeToString(doc)))
      rows = d.value; page = p; more = Boolean(d[MORE]); total = d[TOTAL] ?? -1
      cols = layoutCells(view.layoutxml).filter(x => !x.includes('.'))
      if (e.name) cols = [e.name, ...cols.filter(x => x !== e.name)]
      cols = cols.slice(0, 5)
      checked = new Set()
      draw()
    } catch (err) { grid.replaceChildren(h('p', {class: 'error'}, err.message)) }
  }
  function draw() {
    const gcols = cols.map((c, i) => ({name: c, label: attrOf(e.key, c)?.label || c, width: widths[e.key + '.' + c] || (i ? 150 : 220)}))
    const t = gridTable({cols: gcols, rows, idOf: r => r[e.id], sel: checked, label: e.plural, sortState: () => null,
      cell: (r, c) => h('td', {title: String(fmt(r, c.name))}, String(fmt(r, c.name))),
      onOpen: r => { if (multi) { add([r]); drawChips() } else dlg.close([ref(r)]) },
      onChange: () => { if (!multi && checked.size > 1) { const last = [...checked].at(-1); checked.clear(); checked.add(last); for (const tr of grid.querySelectorAll('tbody tr')) { const on = tr.dataset.id === last; tr.classList.toggle('sel', on); tr.querySelector('input').checked = on } } stat() },
      onResize: (c, w) => { widths[e.key + '.' + c.name] = w },
      refresh: () => run(page)})
    t.classList.toggle('single', !multi)
    grid.replaceChildren(t, ...(rows.length ? [] : [h('p', {class: 'empty'}, 'No records found.')]))
    pager.replaceChildren(
      h('button', {type: 'button', 'aria-label': 'First page', disabled: page === 1, onclick: () => run(1)}, icon('first')),
      h('button', {type: 'button', 'aria-label': 'Previous page', disabled: page === 1, onclick: () => run(page - 1)}, icon('prev')),
      h('span', {}, 'Page ' + page),
      h('button', {type: 'button', 'aria-label': 'Next page', disabled: !more, onclick: () => run(page + 1)}, icon('next')))
    stat()
  }
  function stat() {
    const start = rows.length ? (page - 1) * PAGE + 1 : 0, end = (page - 1) * PAGE + rows.length
    status.textContent = `${start} - ${end} of ${total >= 0 ? total : end + (more ? '+' : '')} (${checked.size} selected)`
  }
  const add = list => { for (const r of list) if (!chosen.some(c => c.id === r[e.id])) chosen.push(ref(r)) }
  const hint = h('p', {class: 'lkhint'}, 'Double-click a record to add it, or check records and choose Select.')
  function drawChips() {
    hint.hidden = chosen.length > 0
    chips.replaceChildren(...chosen.map(c => h('button', {type: 'button', class: 'chipsel' + (chipSel.has(c.id) ? ' on' : ''), role: 'option', 'aria-selected': String(chipSel.has(c.id)),
      onclick: () => { chipSel.has(c.id) ? chipSel.delete(c.id) : chipSel.add(c.id); drawChips() }}, icon(c.type === 'team' ? 'team' : c.type === 'systemuser' ? 'user' : 'record'), h('span', {}, c.name))))
  }
  lookFor.onchange = async () => { e = ents.get(lookFor.value); await loadViews(); run(1) }
  lookIn.onchange = () => { view = list[Number(lookIn.value)]; run(1) }
  q.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); run(1) } }
  const body = h('div', {class: 'lkbody'},
    h('div', {class: 'lkform'}, h('label', {for: 'lkf' + n}, 'Look for'), lookFor, h('label', {for: 'lki' + n}, 'Look in'), lookIn,
      h('label', {for: 'lks' + n}, 'Search'), h('span', {class: 'searchbox'}, q, h('button', {type: 'button', class: 'searchbtn', 'aria-label': 'Search', onclick: () => run(1)}, icon('lookup')))),
    grid, h('div', {class: 'lkfoot'}, status, pager),
    multi && h('div', {class: 'lksel'}, h('div', {class: 'lkbtns'},
      h('button', {type: 'button', class: 'btn', onclick: () => { add(rows.filter(r => checked.has(r[e.id]))); drawChips() }}, 'Select'),
      h('button', {type: 'button', class: 'btn', onclick: () => { chosen = chosen.filter(c => !chipSel.has(c.id)); chipSel.clear(); drawChips() }}, 'Remove')),
    h('div', {class: 'lkchips'}, h('div', {class: 'lbl'}, 'Selected records:'), chips, hint)))
  dlg = modal({title, subtitle: 'Enter your search criteria.', body, cls: 'lookup',
    footLeft: allowNew && h('button', {type: 'button', class: 'btn', onclick: () => { try { openNew(e.key) } catch (err) { dlg.message(err.message) } }}, 'New'),
    buttons: [{label: 'Add', primary: true, onClick: () => {
      if (multi) { add(rows.filter(r => checked.has(r[e.id]))); return chosen.slice() }
      const r = rows.find(x => checked.has(x[e.id]))
      if (!r) throw Error('Select a record, then choose Add.')
      return [ref(r)]
    }}, {label: 'Cancel', value: null}]})
  drawChips()
  loadViews().then(() => run(1)).catch(err => grid.replaceChildren(h('p', {class: 'error'}, err.message)))
  q.focus()
  return dlg.result
}

function selectValues(all, current, label) {
  let sel = all.map(o => o.value).filter(v => current.includes(v))
  for (const v of current) if (!sel.includes(v)) sel.push(v)
  const avail = h('select', {multiple: true, size: '10', class: 'vlist', id: 'sv-avail', 'aria-label': 'Available Values'})
  const chosen = h('select', {multiple: true, size: '10', class: 'vlist', id: 'sv-chosen', 'aria-label': 'Selected Values'})
  const name = v => all.find(o => o.value === v)?.label ?? v
  const draw = () => { avail.replaceChildren(...all.filter(o => !sel.includes(o.value)).map(o => new Option(o.label, o.value))); chosen.replaceChildren(...sel.map(v => new Option(name(v), v))) }
  const add = () => { const pick = [...avail.selectedOptions].map(o => o.value); sel = all.map(o => o.value).filter(v => sel.includes(v) || pick.includes(v)); draw() }
  const drop = () => { const pick = [...chosen.selectedOptions].map(o => o.value); sel = sel.filter(v => !pick.includes(v)); draw() }
  avail.ondblclick = add
  chosen.ondblclick = drop
  draw()
  const body = h('div', {class: 'vpick'}, h('div', {}, h('label', {for: 'sv-avail'}, 'Available Values:'), avail),
    h('div', {class: 'varrows'}, h('button', {type: 'button', class: 'btn varrow', 'aria-label': 'Add selected values', title: 'Add selected values', onclick: add}, '→'), h('button', {type: 'button', class: 'btn varrow', 'aria-label': 'Remove selected values', title: 'Remove selected values', onclick: drop}, '←')),
    h('div', {}, h('label', {for: 'sv-chosen'}, 'Selected Values:'), chosen))
  return ask({title: 'Select Values', subtitle: label ? `Choose the ${label} values to match.` : null, body, cls: 'small values', buttons: [{label: 'OK', primary: true, onClick: () => sel.slice()}, {label: 'Cancel', value: null}]})
}

function propsDialog(name = '', description = '') {
  const n = h('input', {id: 'qp-name', maxlength: '100', value: name, required: true, 'aria-required': 'true'})
  const d = h('textarea', {id: 'qp-desc', rows: '4', maxlength: '2000'})
  d.value = description
  const body = h('div', {class: 'form'}, h('label', {for: 'qp-name'}, 'Name', h('span', {class: 'req', 'aria-hidden': 'true'}, ' *')), n, h('label', {for: 'qp-desc'}, 'Description'), d)
  return ask({title: 'Query Properties', body, cls: 'small', onReady: api => { n.focus(); n.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); api.button('OK').click() } } },
    buttons: [{label: 'OK', primary: true, onClick: () => { const v = n.value.trim(); if (!v) { n.focus(); throw Error('Enter a name for the view.') } return {name: v, description: d.value.trim()} }}, {label: 'Cancel', value: null}]})
}
async function saveView(asNew) {
  if (!validate()) return
  const fetchxml = FX.build(S.q, {id: S.ent.id, attr: attrOf}), layoutxml = FX.layout(S.q, S.ent)
  if (asNew || S.view.kind !== 'user') {
    const p = await propsDialog()
    if (!p) return
    await busy('Saving…', async () => {
      const r = await api('userqueries?$select=userqueryid,name', {method: 'POST', headers: {Prefer: 'return=representation'},
        body: {name: p.name, description: p.description, returnedtypecode: S.ent.key, fetchxml, layoutxml, querytype: 0}})
      const id = r.userqueryid || /\(([0-9a-f-]{36})\)/i.exec(r.entityId || '')?.[1]
      S.view = {kind: 'user', id, name: p.name, description: p.description}
      caches.views.delete(S.ent.key)
      await fillViewPicker()
      renderQuery()
      notify(`Saved view "${p.name}" created.`)
    })
    return
  }
  await busy('Saving…', async () => {
    await api(`userqueries(${S.view.id})`, {method: 'PATCH', body: {fetchxml, layoutxml}})
    caches.views.delete(S.ent.key)
    notify(`Saved view "${S.view.name}" updated.`)
  })
}
async function editProperties() {
  const p = await propsDialog(S.view.name, S.view.description)
  if (!p) return
  await busy('Saving…', async () => {
    await api(`userqueries(${S.view.id})`, {method: 'PATCH', body: {name: p.name, description: p.description}})
    Object.assign(S.view, p)
    caches.views.delete(S.ent.key)
    await fillViewPicker()
    renderQuery()
    notify('Query properties updated.')
  })
}
function fetchText() { return validate() ? FX.build(S.q, {id: S.ent.id, attr: attrOf}) : null }
function downloadFetch() { const x = fetchText(); if (x) download(safeName(S.view.name || S.ent.plural) + '.xml', x, 'application/xml') }
async function viewFetch() {
  const x = fetchText()
  if (!x) return
  const pre = h('pre', {class: 'xml', tabindex: '0'}, x)
  await ask({title: 'Fetch XML', subtitle: S.view.name || S.ent.plural, body: pre, cls: 'wide', buttons: [
    {label: 'Copy', onClick: async () => { await navigator.clipboard.writeText(x); return false }}, {label: 'Close', primary: true, value: null}]})
}

async function editColumns() {
  const d = {columns: structuredClone(S.q.columns), colLinks: structuredClone(S.q.colLinks), orders: structuredClone(S.q.orders)}
  let sel = 0, dlg
  const preview = h('div', {class: 'colprev', role: 'listbox', 'aria-label': 'Columns in this view'})
  const left = h('button', {type: 'button', class: 'btn arrow', 'aria-label': 'Move column left', onclick: () => move(-1)}, '◄')
  const right = h('button', {type: 'button', class: 'btn arrow', 'aria-label': 'Move column right', onclick: () => move(1)}, '►')
  function draw(focus) {
    preview.replaceChildren(...d.columns.map((c, i) => {
      const s = d.orders.findIndex(o => o.attr === c.name)
      return h('div', {class: 'pcol' + (i === sel ? ' sel' : ''), role: 'option', 'aria-selected': String(i === sel), tabindex: i === sel ? '0' : '-1', style: `width:${c.width}px`, title: colLabel(c, d.colLinks),
        onclick: () => { sel = i; draw(true) },
        onkeydown: e => { if (e.key === 'ArrowRight' && sel < d.columns.length - 1) { sel++; draw(true) } if (e.key === 'ArrowLeft' && sel > 0) { sel--; draw(true) } if (e.key === 'Delete') removeCol() }},
      h('span', {class: 'ptext'}, colLabel(c, d.colLinks)), s >= 0 && h('span', {class: 'arrow', 'aria-label': d.orders[s].desc ? 'sorted descending' : 'sorted ascending'}, d.orders[s].desc ? '↓' : '↑'),
      h('span', {class: 'pwidth'}, c.width + 'px'))
    }))
    left.disabled = sel === 0
    right.disabled = sel >= d.columns.length - 1
    if (focus) preview.querySelector('.pcol.sel')?.focus()
  }
  function move(dir) { const j = sel + dir; [d.columns[sel], d.columns[j]] = [d.columns[j], d.columns[sel]]; sel = j; draw(true) }
  function removeCol() {
    if (d.columns.length === 1) return dlg.message('A view needs at least one column.')
    const [gone] = d.columns.splice(sel, 1)
    d.orders = d.orders.filter(o => o.attr !== gone.name)
    sel = Math.min(sel, d.columns.length - 1)
    draw(true)
  }
  async function addCols() {
    await addColumns(d)
    sel = Math.min(sel, d.columns.length - 1)
    draw()
  }
  async function changeProps() {
    const c = d.columns[sel], widths = [...new Set([75, 100, 150, 200, 300, c.width])].sort((x, y) => x - y)
    const body = h('div', {class: 'form radios'}, h('p', {class: 'dtext'}, `Width for ${colLabel(c, d.colLinks)}:`),
      widths.map(w => h('label', {class: 'radio'}, h('input', {type: 'radio', name: 'cw', value: String(w), checked: c.width === w}), w + 'px')))
    const w = await ask({title: 'Change Column Properties', body, cls: 'small', buttons: [{label: 'OK', primary: true, onClick: () => Number(body.querySelector('input:checked').value)}, {label: 'Cancel', value: null}]})
    if (w) { c.width = w; draw(true) }
  }
  async function sorting() {
    const own = d.columns.filter(c => !c.name.includes('.'))
    const block = (n, label, cur, none) => {
      const s = h('select', {id: 'cs' + n}, none && new Option('(none)', ''), own.map(c => new Option(colLabel(c, d.colLinks), c.name)))
      s.value = cur?.attr && own.some(c => c.name === cur.attr) ? cur.attr : none ? '' : own[0]?.name || ''
      const asc = h('input', {type: 'radio', name: 'cd' + n, value: 'asc', checked: !cur?.desc}), desc = h('input', {type: 'radio', name: 'cd' + n, value: 'desc', checked: Boolean(cur?.desc)})
      return {s, desc, el: h('div', {class: 'sortrow'}, h('label', {for: 'cs' + n}, label), s, h('label', {class: 'radio'}, asc, 'Ascending'), h('label', {class: 'radio'}, desc, 'Descending'))}
    }
    const a = block(1, 'Sort By:', d.orders[0], true), b = block(2, 'Then By:', d.orders[1], true)
    const r = await ask({title: 'Configure Sort Order', subtitle: 'Choose the columns to sort by.', body: h('div', {class: 'form'}, a.el, b.el), cls: 'small', buttons: [{label: 'OK', primary: true, onClick: () =>
      [a, b].filter(x => x.s.value).map(x => ({attr: x.s.value, desc: x.desc.checked})).filter((o, i, list) => list.findIndex(y => y.attr === o.attr) === i)}, {label: 'Cancel', value: null}]})
    if (r) { d.orders = r; draw() }
  }
  const body = h('div', {class: 'ecwrap'}, tasks([['addcols', 'Add Columns', addCols], ['sort', 'Configure Sorting', sorting], ['editprops', 'Change Properties', changeProps], ['remove', 'Remove', removeCol]]),
    h('div', {class: 'ecmain'}, h('div', {class: 'ecnav'}, left, right), h('div', {class: 'colscroll'}, preview)))
  dlg = modal({title: 'Edit Columns', subtitle: `Add, remove, and adjust columns and sort order for ${S.ent.plural}.`, body, cls: 'wide', buttons: [{label: 'OK', primary: true, value: true}, {label: 'Cancel', value: false}]})
  draw()
  if (!await dlg.result) return
  S.q.columns = d.columns
  S.q.colLinks = d.colLinks.filter(l => d.columns.some(c => c.name.startsWith(l.alias + '.')))
  S.q.orders = d.orders
  if (S.screen === 'results') runQuery(1)
}
async function addColumns(d) {
  const types = [{label: `${S.ent.label} (Current)`, entity: S.ent.key}]
  for (const r of relSync.get(S.ent.key) || []) if (r.kind === 'n1') types.push({label: r.label, entity: r.entity, rel: r})
  const aliasOf = t => d.colLinks.find(l => l.name === t.entity && l.from === t.rel.from && l.to === t.rel.to)?.alias
  const existing = t => new Set(d.columns.filter(c => t.rel ? aliasOf(t) && c.name.startsWith(aliasOf(t) + '.') : !c.name.includes('.')).map(c => t.rel ? c.name.split('.')[1] : c.name))
  const chosen = new Map()
  const rt = h('select', {id: 'ac-type'}, types.map((t, i) => new Option(t.label, String(i))))
  const list = h('div', {class: 'aclist', role: 'group', 'aria-label': 'Columns'})
  let current = 0
  async function draw() {
    const t = types[current]
    list.replaceChildren(h('p', {class: 'loading'}, 'Loading…'))
    try {
      const a = await attrs(t.entity)
      if (!chosen.has(current)) chosen.set(current, existing(t))
      const set = chosen.get(current)
      list.replaceChildren(...a.list.map(f => h('label', {class: 'acitem', title: f.label}, h('input', {type: 'checkbox', checked: set.has(f.key), onchange: e => e.target.checked ? set.add(f.key) : set.delete(f.key)}), f.label)))
    } catch (err) { list.replaceChildren(h('p', {class: 'error'}, err.message)) }
  }
  rt.onchange = () => { current = Number(rt.value); draw() }
  draw()
  const ok = await ask({title: 'Add Columns', subtitle: 'Select the columns to show in the view.', body: h('div', {class: 'form'}, h('label', {for: 'ac-type'}, 'Record type'), rt, list), cls: 'wide',
    buttons: [{label: 'OK', primary: true, value: true}, {label: 'Cancel', value: false}]})
  if (!ok) return
  for (const [i, set] of chosen) {
    const t = types[i]
    if (!t.rel) {
      for (const k of set) if (!d.columns.some(c => c.name === k)) d.columns.push({name: k, width: autoWidth(colLabel({name: k}, d.colLinks))})
      d.columns = d.columns.filter(c => c.name.includes('.') || set.has(c.name))
      continue
    }
    let alias = aliasOf(t)
    if (set.size && !alias) { alias = 'a_' + crypto.randomUUID().replaceAll('-', ''); d.colLinks.push({alias, name: t.entity, from: t.rel.from, to: t.rel.to}) }
    if (!alias) continue
    for (const k of set) if (!d.columns.some(c => c.name === alias + '.' + k)) d.columns.push({name: alias + '.' + k, width: autoWidth(colLabel({name: alias + '.' + k}, d.colLinks))})
    d.columns = d.columns.filter(c => !c.name.startsWith(alias + '.') || set.has(c.name.slice(alias.length + 1)))
  }
  if (!d.columns.length) d.columns.push({name: S.ent.name || S.ent.id, width: 300})
  d.orders = d.orders.filter(o => d.columns.some(c => c.name === o.attr))
}

const PERMS = [['Read', ['ReadAccess']], ['Write', ['WriteAccess']], ['Delete', ['DeleteAccess']], ['Append', ['AppendAccess', 'AppendToAccess']], ['Assign', ['AssignAccess']], ['Share', ['ShareAccess']]]
const FLAGS = {ReadAccess: 1, WriteAccess: 2, AppendAccess: 4, AppendToAccess: 16, CreateAccess: 32, DeleteAccess: 65536, ShareAccess: 262144, AssignAccess: 524288}
const parseMask = m => typeof m === 'number' ? new Set(Object.entries(FLAGS).filter(([, b]) => m & b).map(([k]) => k)) : new Set(String(m || '').split(/\s*,\s*/).filter(k => k && k !== 'None'))
async function shareDialog(entity, ids) {
  const e = ents.get(entity), view = entity === 'userquery'
  let rows = []
  if (ids.length === 1) {
    const ok = await busy('Loading…', async () => {
      const d = await api(`RetrieveSharedPrincipalsAndAccess(Target=@tid)?@tid=${encodeURIComponent(`{'@odata.id':'${e.set}(${ids[0]})'}`)}`)
      for (const pa of d.PrincipalAccesses || []) {
        const p = pa.Principal || {}, type = (p['@odata.type'] || '').split('.').pop(), id = p.ownerid || p[type + 'id']
        if (type && id) rows.push({type, id, name: '', mask: parseMask(pa.AccessMask)})
      }
      await Promise.all(rows.map(async r => {
        try { const x = await api(`${r.type === 'team' ? 'teams' : 'systemusers'}(${r.id})?$select=${r.type === 'team' ? 'name' : 'fullname'}`); r.name = x.name || x.fullname || r.id } catch { r.name = r.id }
      }))
      return true
    })
    if (!ok) return
  }
  const clone = list => list.map(r => ({...r, mask: new Set(r.mask)}))
  const initial = clone(rows)
  let picked = new Set()
  const box = h('div', {class: 'sharegrid'})
  function draw() {
    const all = h('input', {type: 'checkbox', 'aria-label': 'Select all users and teams', checked: rows.length > 0 && picked.size === rows.length, onchange: () => { picked = all.checked ? new Set(rows.map(r => r.id)) : new Set(); draw() }})
    const body = h('tbody', {}, rows.map(r => h('tr', {class: picked.has(r.id) ? 'sel' : ''},
      h('td', {class: 'chk'}, h('input', {type: 'checkbox', 'aria-label': 'Select ' + r.name, checked: picked.has(r.id), onchange: ev => { ev.target.checked ? picked.add(r.id) : picked.delete(r.id); draw() }})),
      h('td', {class: 'who'}, icon(r.type === 'team' ? 'team' : 'user'), h('span', {}, r.name)),
      PERMS.map(([l, flags]) => {
        const off = view && l === 'Append'
        return h('td', {class: 'perm'}, h('input', {type: 'checkbox', 'aria-label': `${l} permission for ${r.name}`, disabled: off, checked: !off && flags.some(f => r.mask.has(f)),
          onchange: ev => { for (const f of flags) ev.target.checked ? r.mask.add(f) : r.mask.delete(f) }}))
      }))))
    if (!rows.length) body.append(h('tr', {}, h('td', {colspan: String(PERMS.length + 2), class: 'empty'}, 'Not shared with anyone yet. Choose Add User/Team.')))
    box.replaceChildren(h('table', {class: 'grid share'}, h('thead', {}, h('tr', {}, h('th', {class: 'chk'}, all), h('th', {}, 'Name'), PERMS.map(([l]) => h('th', {class: 'perm'}, l)))), body))
  }
  async function addPeople() {
    const list = await lookupDialog({targets: ['systemuser', 'team'], multi: true})
    for (const p of list || []) if (!rows.some(r => r.id === p.id)) rows.push({type: p.type, id: p.id, name: p.name, mask: new Set(['ReadAccess'])})
    draw()
  }
  function toggle() {
    const on = rows.filter(r => picked.has(r.id))
    const flags = PERMS.filter(([l]) => !(view && l === 'Append')).flatMap(([, f]) => f)
    const full = on.length && on.every(r => flags.every(f => r.mask.has(f)))
    for (const r of on) for (const f of flags) full ? r.mask.delete(f) : r.mask.add(f)
    draw()
  }
  draw()
  const noun = view ? 'saved view' : ids.length === 1 ? e.label.toLowerCase() : e.plural.toLowerCase()
  const body = h('div', {class: 'sharewrap'}, tasks([['adduser', 'Add User/Team', addPeople], ['remove', 'Remove Selected Items', () => { rows = rows.filter(r => !picked.has(r.id)); picked.clear(); draw() }],
    ['toggle', 'Toggle All Permissions of the Selected Items', toggle], ['reset', 'Reset', () => { rows = clone(initial); picked.clear(); draw() }]]), box)
  const done = await ask({title: view ? 'Share saved view' : `Share ${ids.length === 1 ? e.label : e.plural}`, subtitle: `Choose the users or team you want to share the ${noun} with, and give them specific permissions.`, body, cls: 'share',
    buttons: [{label: 'Share', primary: true, onClick: async () => {
      const target = id => ({'@odata.type': 'Microsoft.Dynamics.CRM.' + entity, [e.id]: id})
      const principal = r => ({'@odata.type': 'Microsoft.Dynamics.CRM.' + r.type, [r.type + 'id']: r.id})
      const same = (a, b) => a.size === b.size && [...a].every(x => b.has(x))
      for (const id of ids) {
        for (const r of rows) {
          const before = initial.find(x => x.id === r.id)
          const access = {Principal: principal(r), AccessMask: [...r.mask].join(', ')}
          if (!r.mask.size) { if (before) await api('RevokeAccess', {method: 'POST', body: {Target: target(id), Revokee: principal(r)}}) }
          else if (!before) await api('GrantAccess', {method: 'POST', body: {Target: target(id), PrincipalAccess: access}})
          else if (!same(before.mask, r.mask)) await api('ModifyAccess', {method: 'POST', body: {Target: target(id), PrincipalAccess: access}})
        }
        for (const b of initial) if (!rows.some(r => r.id === b.id)) await api('RevokeAccess', {method: 'POST', body: {Target: target(id), Revokee: principal(b)}})
      }
      return true
    }}, {label: 'Cancel', value: null}]})
  if (done) notify('Sharing updated.')
}
function assignDialog(count, noun) {
  let other = null
  const me = h('input', {type: 'radio', name: 'asg', id: 'asg-me', checked: true}), them = h('input', {type: 'radio', name: 'asg', id: 'asg-other'})
  const field = h('span', {class: 'lkval single'})
  const drawField = () => field.replaceChildren(h('span', {class: 'ph'}, other && h('span', {class: 'chip'}, icon(other.type === 'team' ? 'team' : 'user'), h('span', {class: 'cname'}, other.name))),
    h('button', {type: 'button', class: 'lkbtn', 'aria-label': 'Look up a user or team', onclick: pick}, icon('lookup')))
  async function pick() {
    const r = await lookupDialog({targets: ['systemuser', 'team'], multi: false, title: 'Look Up Record'}).catch(say)
    if (r?.[0]) { other = r[0]; them.checked = true; drawField() }
  }
  drawField()
  const body = h('div', {class: 'form'}, h('p', {class: 'dtext'}, `You have selected ${count} ${noun}. To whom would you like to assign ${count === 1 ? 'it' : 'them'}?`),
    h('label', {class: 'radio', for: 'asg-me'}, me, 'Assign to me'), h('label', {class: 'radio', for: 'asg-other'}, them, 'Assign to another User or Team'), h('div', {class: 'indent'}, field))
  return ask({title: 'Assign to Team or User', body, cls: 'small', buttons: [{label: 'Assign', primary: true, onClick: () => {
    if (me.checked) return {type: 'systemuser', id: connection.userId}
    if (!other) throw Error('Choose a user or team to assign to.')
    return other
  }}, {label: 'Cancel', value: null}]})
}
async function about() {
  await ask({title: 'Legacy Advanced Find for Dataverse', cls: 'small', body: h('div', {class: 'form'},
    h('p', {class: 'dtext'}, 'Version ' + $('#build').textContent),
    h('p', {class: 'dtext'}, demo ? 'Using sample data. Nothing is sent to Dynamics 365.' : 'Connected to ' + new URL(originUrl).hostname + (connection.userName ? ' as ' + connection.userName : '') + '.'),
    h('p', {class: 'dtext'}, 'Saved views, sharing, assignments, status changes and values you edit in the grid are written to Dataverse with your permissions.'),
    h('p', {class: 'dtext note'}, 'An independent tool. Not affiliated with or endorsed by Microsoft. Dynamics 365 and Dataverse are trademarks of Microsoft.')),
  buttons: [{label: 'Close', primary: true, value: null}]})
}

// ---------- Wiring ----------
const on = (id, fn) => { $('#' + id).onclick = guarded(fn) }
on('find', async () => { if (S.screen !== 'query' && await leaveEdits()) { showScreen('query'); renderQuery() } })
on('ctxtab', () => showRibbon('ctx'))
for (const b of document.querySelectorAll('.backq')) b.onclick = guarded(async () => { if (await leaveEdits()) { showScreen('query'); renderQuery() } })
for (const box of document.querySelectorAll('.editgrid')) box.onchange = () => guarded(setEditing)(box.checked)
on('r-save', saveEdits)
on('r-discard', async () => { if (await leaveEdits()) renderResults() })
addEventListener('beforeunload', e => { if (S.edit.changes.size) e.preventDefault() })
$('#signout').onclick = () => { location.href = 'index.html?signin=1' }
document.addEventListener('keydown', e => {
  if (e.key.toLowerCase() === 's' && (e.ctrlKey || e.metaKey) && S.screen === 'results' && S.edit.changes.size && !document.querySelector('dialog[open]')) {
    e.preventDefault()
    return $('#r-save').click()
  }
  if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey) || e.defaultPrevented || S.screen !== 'query' || document.querySelector('dialog[open]')) return
  e.preventDefault()
  closeMenu()
  $('#run').click()
})
on('file', () => popup($('#file'), [
  {label: 'Save', icon: 'save', disabled: S.view.kind !== 'user', onClick: () => saveView(false)},
  {label: 'Save As', icon: 'save', onClick: () => saveView(true)},
  '-',
  {label: 'Download Fetch XML', icon: 'download', onClick: downloadFetch},
  {label: 'View Fetch XML', icon: 'details', onClick: viewFetch},
  '-',
  {label: 'About', icon: 'info', onClick: about},
  {label: demo ? 'Exit Sample Data' : 'Disconnect', icon: 'exit', onClick: () => { location.href = 'index.html?signin=1' }}], {cls: 'filemenu'}))
on('query', () => { showScreen('query'); renderQuery() })
on('saved', () => openSaved(S.ent.key))
on('run', () => runQuery(1))
on('reset', () => busy('Loading…', async () => {
  const q = await newQuery(S.ent.key)
  await prepare(q)
  S.q = q; S.view = {kind: 'new'}; S.details = true
  resetResults()
  renderQuery()
}))
on('update', () => saveView(false))
on('save', () => saveView(true))
on('columns', editColumns)
on('props', editProperties)
on('clear', () => { S.q.filter = FX.group(); S.q.links = []; S.details = true; changed() })
on('and', () => groupSelected('and'))
on('or', () => groupSelected('or'))
on('details', () => { S.details = !S.details; renderCriteria() })
on('download', downloadFetch)
on('r-new', () => openNew(S.ent.key))
on('r-edit', () => openRecord(S.ent.key, selected()[0]))
on('r-activate', () => setState(S.ent.key, selected(), 0, () => runQuery(S.res.page)))
on('r-deactivate', () => setState(S.ent.key, selected(), 1, () => runQuery(S.res.page)))
on('r-delete', () => deleteRecords(S.ent.key, selected(), () => runQuery(S.res.page)))
on('r-assign', () => assign(S.ent.key, selected(), () => runQuery(S.res.page)))
on('r-share', () => shareDialog(S.ent.key, selected()))
on('r-copylink', () => copyLinks(selected().map(id => recordUrl(S.ent.key, id))))
on('r-emaillink', () => emailLinks(selected().map(id => ({name: nameOfRow(id), url: recordUrl(S.ent.key, id)}))))
on('r-workflow', () => runWorkflow(selected()))
on('r-export', exportExcel)
on('sv-type', () => popup($('#sv-type'), afTables().map(t => ({label: t.plural, checked: t.key === S.sv.entity, onClick: () => { S.sv.entity = t.key; loadSaved() }})), {cls: 'tall'}))
on('sv-default', () => {
  const r = svRow(svSelected()[0])
  localStorage.setItem(defKey(S.sv.entity), r.userqueryid)
  notify(`"${r.name}" is now your default Advanced Find view for ${entPlural(S.sv.entity)}.`)
})
on('sv-activate', () => setState('userquery', svSelected(), 0, afterViewChange))
on('sv-deactivate', () => setState('userquery', svSelected(), 1, afterViewChange))
on('sv-delete', () => deleteRecords('userquery', svSelected(), afterViewChange))
on('sv-assign', () => assign('userquery', svSelected(), afterViewChange))
on('sv-share', () => shareDialog('userquery', svSelected()))
on('sv-copylink', () => copyLinks(svSelected().map(id => viewUrl(S.sv.entity, id))))
on('sv-emaillink', () => emailLinks(svSelected().map(id => ({name: svRow(id).name, url: viewUrl(S.sv.entity, id)}))))
$('#lookfor').onchange = e => { const k = e.target.value; e.target.value = S.ent.key; selectEntity(k) }
$('#useview').onchange = e => {
  const v = e.target.value
  busy('Loading…', async () => {
    if (v === 'new') {
      const q = await newQuery(S.ent.key)
      await prepare(q)
      S.q = q; S.view = {kind: 'new'}; S.details = true
      resetResults()
    } else {
      const list = await viewsFor(S.ent.key)
      const row = v.startsWith('s:') ? list.system.find(x => x.savedqueryid === v.slice(2)) : list.user.find(x => x.userqueryid === v.slice(2))
      if (!row) throw Error('That view is no longer available.')
      await applyView(toView(row, v.startsWith('s:') ? 'system' : 'user'))
    }
    renderQuery()
  }).finally(syncViewPicker)
}

$('#criteria').addEventListener('scroll', closeMenu, {passive: true})
// Anything that slips past a handler still reaches the notification bar.
addEventListener('unhandledrejection', e => { e.preventDefault(); say(e.reason instanceof Error ? e.reason : Error(String(e.reason || 'Something went wrong.'))) })
addEventListener('error', e => { if (e.error) say(e.error) })

;(async () => {
  $('#env').textContent = demo ? 'Sample data' : new URL(originUrl).hostname
  $('#signout').textContent = demo ? 'Exit sample data' : 'Disconnect'
  $('#signout').hidden = false
  $('#run').title = `Run the query and show the results (${runKeys}).`
  try { S.edit.on = localStorage.getItem('editgrid') === '1' } catch {}
  editRibbon()
  await busy('Loading…', async () => {
    await loadEntities()
    const last = localStorage.getItem('afEntity:' + orgKey)
    const start = [last, 'account', afTables()[0]?.key].find(k => k && ents.get(k)?.af)
    if (!start) throw Error('No tables are available for Advanced Find in this environment.')
    await selectEntity(start)
  })
  if (!connection.userName && connection.userId) {
    try { connection.userName = (await api(`systemusers(${connection.userId})?$select=fullname`)).fullname } catch {}
  }
  if (connection.userName) $('#who').textContent = connection.userName
})()
