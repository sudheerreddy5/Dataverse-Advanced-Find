'use strict'
// Query model, legacy Advanced Find operators, and FetchXML / layoutxml conversion.
const FX = (() => {
  const TEXT = new Set(['String', 'Memo', 'Uniqueidentifier'])
  const NUM = new Set(['Integer', 'BigInt', 'Decimal', 'Double', 'Money'])
  const LOOKUP = new Set(['Lookup', 'Customer', 'Owner'])
  const CHOICE = new Set(['Picklist', 'State', 'Status', 'MultiSelectPicklist'])

  const OPS = {}
  const def = (kind, list) => { for (const [k, label] of list) OPS[k] = {label, kind} }
  def('value', [['eq', 'Equals'], ['ne', 'Does Not Equal'], ['gt', 'Is Greater Than'], ['ge', 'Is Greater Than or Equal To'], ['lt', 'Is Less Than'], ['le', 'Is Less Than or Equal To']])
  def('like', [['like', 'Contains'], ['not-like', 'Does Not Contain'], ['begins-with', 'Begins With'], ['not-begin-with', 'Does Not Begin With'], ['ends-with', 'Ends With'], ['not-end-with', 'Does Not End With']])
  def('date', [['on', 'On'], ['on-or-after', 'On or After'], ['on-or-before', 'On or Before']])
  def('none', [['yesterday', 'Yesterday'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['next-seven-days', 'Next 7 Days'], ['last-seven-days', 'Last 7 Days'], ['next-week', 'Next Week'], ['last-week', 'Last Week'], ['this-week', 'This Week'], ['next-month', 'Next Month'], ['last-month', 'Last Month'], ['this-month', 'This Month'], ['next-year', 'Next Year'], ['last-year', 'Last Year'], ['this-year', 'This Year']])
  def('x', [['last-x-hours', 'Last X Hours'], ['next-x-hours', 'Next X Hours'], ['last-x-days', 'Last X Days'], ['next-x-days', 'Next X Days'], ['last-x-weeks', 'Last X Weeks'], ['next-x-weeks', 'Next X Weeks'], ['last-x-months', 'Last X Months'], ['next-x-months', 'Next X Months'], ['last-x-years', 'Last X Years'], ['next-x-years', 'Next X Years'], ['olderthan-x-minutes', 'Older Than X Minutes'], ['olderthan-x-hours', 'Older Than X Hours'], ['olderthan-x-days', 'Older Than X Days'], ['olderthan-x-weeks', 'Older Than X Weeks'], ['olderthan-x-months', 'Older Than X Months'], ['olderthan-x-years', 'Older Than X Years']])
  def('year', [['in-fiscal-year', 'In Fiscal Year']])
  def('period', [['in-fiscal-period', 'In Fiscal Period']])
  def('periodyear', [['in-fiscal-period-and-year', 'In Fiscal Period and Year'], ['in-or-before-fiscal-period-and-year', 'In or Before Fiscal Period and Year'], ['in-or-after-fiscal-period-and-year', 'In or After Fiscal Period and Year']])
  def('none', [['last-fiscal-year', 'Last Fiscal Year'], ['this-fiscal-year', 'This Fiscal Year'], ['next-fiscal-year', 'Next Fiscal Year'], ['last-fiscal-period', 'Last Fiscal Period'], ['this-fiscal-period', 'This Fiscal Period'], ['next-fiscal-period', 'Next Fiscal Period']])
  def('x', [['last-x-fiscal-years', 'Last X Fiscal Years'], ['next-x-fiscal-years', 'Next X Fiscal Years'], ['last-x-fiscal-periods', 'Last X Fiscal Periods'], ['next-x-fiscal-periods', 'Next X Fiscal Periods']])
  def('none', [['eq-userid', 'Equals Current User'], ['ne-userid', 'Does Not Equal Current User'], ['eq-userteams', "Equals Current User's Teams"], ['eq-useroruserteams', "Equals Current User Or User's Teams"], ['eq-businessid', 'Equals Current Business Unit'], ['ne-businessid', 'Does Not Equal Current Business Unit']])
  def('options', [['contain-values', 'Contain Values'], ['not-contain-values', 'Does Not Contain Values']])
  def('none', [['not-null', 'Contains Data'], ['null', 'Does Not Contain Data']])

  const DATE_OPS = ['on', 'on-or-after', 'on-or-before', 'yesterday', 'today', 'tomorrow', 'next-seven-days', 'last-seven-days', 'next-week', 'last-week', 'this-week', 'next-month', 'last-month', 'this-month', 'next-year', 'last-year', 'this-year', 'last-x-hours', 'next-x-hours', 'last-x-days', 'next-x-days', 'last-x-weeks', 'next-x-weeks', 'last-x-months', 'next-x-months', 'last-x-years', 'next-x-years', 'olderthan-x-minutes', 'olderthan-x-hours', 'olderthan-x-days', 'olderthan-x-weeks', 'olderthan-x-months', 'olderthan-x-years', 'in-fiscal-year', 'in-fiscal-period', 'in-fiscal-period-and-year', 'in-or-before-fiscal-period-and-year', 'in-or-after-fiscal-period-and-year', 'last-fiscal-year', 'this-fiscal-year', 'next-fiscal-year', 'last-x-fiscal-years', 'next-x-fiscal-years', 'last-fiscal-period', 'this-fiscal-period', 'next-fiscal-period', 'last-x-fiscal-periods', 'next-x-fiscal-periods', 'not-null', 'null']

  function operators(a) {
    const t = a?.type
    if (t === 'String' || t === 'Memo') return ['eq', 'ne', 'like', 'not-like', 'begins-with', 'not-begin-with', 'ends-with', 'not-end-with', 'not-null', 'null']
    if (NUM.has(t)) return ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'not-null', 'null']
    if (t === 'DateTime') return DATE_OPS
    if (LOOKUP.has(t)) {
      const targets = a.targets || []
      const users = t === 'Owner' || targets.includes('systemuser')
      const teams = t === 'Owner' || targets.includes('team')
      return ['eq', 'ne', ...(users ? ['eq-userid', 'ne-userid'] : []), ...(teams ? ['eq-userteams', 'eq-useroruserteams'] : []),
        ...(targets.includes('businessunit') ? ['eq-businessid', 'ne-businessid'] : []), 'not-null', 'null']
    }
    if (t === 'MultiSelectPicklist') return ['contain-values', 'not-contain-values', 'not-null', 'null']
    return ['eq', 'ne', 'not-null', 'null']
  }
  const defaultOp = a => a?.type === 'DateTime' ? 'on' : a?.type === 'MultiSelectPicklist' ? 'contain-values' : 'eq'
  const opLabel = op => OPS[op]?.label || op

  // What the value box of a condition holds: none, text, number, date, x, year, period, periodyear, lookup, options, bool
  function valueKind(op, a) {
    const kind = OPS[op]?.kind
    if (kind === 'like') return 'text'
    if (kind && kind !== 'value') return kind
    const t = a?.type
    if (!t || TEXT.has(t)) return 'text'
    if (NUM.has(t)) return 'number'
    if (LOOKUP.has(t)) return 'lookup'
    if (CHOICE.has(t)) return 'options'
    if (t === 'Boolean') return 'bool'
    if (t === 'DateTime') return 'date'
    return 'text'
  }

  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
  const likeEsc = v => String(v ?? '').replace(/[[%_]/g, m => '[' + m + ']')
  const likeUnesc = v => v.replace(/\[([%_[])\]/g, '$1')
  const LIKE = {like: ['like', '%', '%'], 'not-like': ['not-like', '%', '%'], 'begins-with': ['like', '', '%'], 'not-begin-with': ['not-like', '', '%'], 'ends-with': ['like', '%', ''], 'not-end-with': ['not-like', '%', '']}

  const group = (type = 'and', items = []) => ({kind: 'group', type, items})
  const blank = (entity, columns = [], orders = []) => ({entity, filter: group(), links: [], columns, colLinks: [], orders})
  const isEmpty = g => !g.items.some(i => i.kind === 'cond' || !isEmpty(i))

  function condXml(c, pad, a) {
    const attr = `attribute="${esc(c.attr)}"` + (c.entityname ? ` entityname="${esc(c.entityname)}"` : '')
    const kind = valueKind(c.op, a)
    const vals = c.values || []
    const one = (op, v, extra = '') => `${pad}<condition ${attr} operator="${esc(op)}"${extra} value="${esc(v)}" />`
    const many = (op, items) => [`${pad}<condition ${attr} operator="${esc(op)}">`, ...items, `${pad}</condition>`].join('\n')
    if (kind === 'none') return `${pad}<condition ${attr} operator="${esc(c.op)}" />`
    if (c.raw) return one(c.op, vals[0])
    if (LIKE[c.op]) {
      const [op, before, after] = LIKE[c.op]
      return one(op, before + likeEsc(vals[0]) + after)
    }
    if (kind === 'lookup') {
      const ui = i => (c.names?.[i] ? ` uiname="${esc(c.names[i])}"` : '') + (c.types?.[i] ? ` uitype="${esc(c.types[i])}"` : '')
      if (vals.length === 1) return one(c.op, vals[0], ui(0))
      return many(c.op === 'eq' ? 'in' : c.op === 'ne' ? 'not-in' : c.op, vals.map((v, i) => `${pad}  <value${ui(i)}>${esc(v)}</value>`))
    }
    if (kind === 'periodyear' || kind === 'options' && (vals.length !== 1 || !['eq', 'ne'].includes(c.op))) {
      const op = kind === 'options' ? ({eq: 'in', ne: 'not-in'}[c.op] || c.op) : c.op
      return many(op, vals.map(v => `${pad}  <value>${esc(v)}</value>`))
    }
    return one(c.op, vals[0])
  }

  function filterXml(g, pad, out, entity, attr) {
    if (isEmpty(g)) return
    out.push(`${pad}<filter type="${g.type === 'or' ? 'or' : 'and'}">`)
    for (const i of g.items) {
      if (i.kind === 'group') filterXml(i, pad + '  ', out, entity, attr)
      else out.push(condXml(i, pad + '  ', attr(entity, i.attr)))
    }
    out.push(`${pad}</filter>`)
  }

  function linkXml(k, pad, out, attr) {
    let inner = pad
    if (k.intersect) {
      out.push(`${pad}<link-entity name="${esc(k.intersect)}" from="${esc(k.ifrom)}" to="${esc(k.ito)}" visible="false" intersect="true">`)
      inner = pad + '  '
    }
    const type = k.linkType && k.linkType !== 'inner' ? ` link-type="${esc(k.linkType)}"` : ''
    out.push(`${inner}<link-entity name="${esc(k.name)}" from="${esc(k.from)}" to="${esc(k.to)}" alias="${esc(k.alias)}"${type}>`)
    filterXml(k.filter, inner + '  ', out, k.name, attr)
    for (const sub of k.links) linkXml(sub, inner + '  ', out, attr)
    out.push(`${inner}</link-entity>`)
    if (k.intersect) out.push(`${pad}</link-entity>`)
  }

  // o: {id, count, page, total, extra:[conditions], attr:(entity, name) => attribute metadata}
  function build(q, o = {}) {
    const attr = o.attr || (() => null)
    const out = []
    const paging = o.count ? ` count="${o.count}" page="${o.page || 1}"` : ''
    out.push(`<fetch version="1.0" output-format="xml-platform" mapping="logical" distinct="${q.links.length > 0}"${paging}${o.total ? ' returntotalrecordcount="true"' : ''}>`)
    out.push(`  <entity name="${esc(q.entity)}">`)
    const own = q.columns.filter(c => !c.name.includes('.')).map(c => c.name)
    for (const n of new Set([...own, ...(o.id ? [o.id] : [])])) out.push(`    <attribute name="${esc(n)}" />`)
    for (const s of q.orders) out.push(`    <order attribute="${esc(s.attr)}" descending="${Boolean(s.desc)}" />`)
    const root = o.extra?.length ? group('and', [q.filter, ...o.extra]) : q.filter
    filterXml(root, '    ', out, q.entity, attr)
    for (const k of q.links) linkXml(k, '    ', out, attr)
    for (const k of q.colLinks) {
      const names = q.columns.filter(c => c.name.startsWith(k.alias + '.')).map(c => c.name.slice(k.alias.length + 1))
      if (!names.length) continue
      out.push(`    <link-entity name="${esc(k.name)}" from="${esc(k.from)}" to="${esc(k.to)}" visible="false" link-type="outer" alias="${esc(k.alias)}">`)
      for (const n of names) out.push(`      <attribute name="${esc(n)}" />`)
      out.push('    </link-entity>')
    }
    out.push('  </entity>', '</fetch>')
    return out.join('\n')
  }

  function layout(q, e) {
    const cells = q.columns.map(c => `<cell name="${esc(c.name)}" width="${Number(c.width) || 100}"${c.name.includes('.') ? ' disableSorting="1"' : ''} />`).join('')
    return `<grid name="resultset" object="${Number(e.otc) || 0}" jump="${esc(e.name || '')}" select="1" icon="1" preview="1"><row name="result" id="${esc(e.id)}">${cells}</row></grid>`
  }

  const kids = (el, tag) => [...el.children].filter(k => k.tagName === tag)
  function xmlDoc(text, what) {
    const doc = new DOMParser().parseFromString(text || '', 'application/xml')
    if (doc.querySelector('parsererror') || !doc.documentElement) throw Error(`The ${what} could not be read.`)
    return doc
  }

  function parseCond(el) {
    const values = kids(el, 'value')
    const list = values.length
      ? values.map(v => ({v: v.textContent.trim(), name: v.getAttribute('uiname'), type: v.getAttribute('uitype')}))
      : el.hasAttribute('value') ? [{v: el.getAttribute('value'), name: el.getAttribute('uiname'), type: el.getAttribute('uitype')}] : []
    const c = {kind: 'cond', attr: el.getAttribute('attribute'), op: el.getAttribute('operator'), values: list.map(x => x.v)}
    if (el.getAttribute('entityname')) c.entityname = el.getAttribute('entityname')
    if (list.some(x => x.name || x.type)) { c.names = list.map(x => x.name || ''); c.types = list.map(x => x.type || '') }
    if (c.op === 'in') c.op = 'eq'
    if (c.op === 'not-in') c.op = 'ne'
    if ((c.op === 'like' || c.op === 'not-like') && c.values.length) {
      const v = c.values[0], neg = c.op === 'not-like'
      const plain = s => !/[%_[]/.test(s.replace(/\[[%_[]\]/g, ''))
      let m
      if ((m = /^%(.*)%$/s.exec(v)) && plain(m[1])) c.values = [likeUnesc(m[1])]
      else if ((m = /^(.*)%$/s.exec(v)) && plain(m[1])) { c.op = neg ? 'not-begin-with' : 'begins-with'; c.values = [likeUnesc(m[1])] }
      else if ((m = /^%(.*)$/s.exec(v)) && plain(m[1])) { c.op = neg ? 'not-end-with' : 'ends-with'; c.values = [likeUnesc(m[1])] }
      else c.raw = true
    }
    return c
  }
  function parseFilter(el) {
    const g = group(el.getAttribute('type') === 'or' ? 'or' : 'and')
    for (const k of el.children) {
      if (k.tagName === 'condition') g.items.push(parseCond(k))
      else if (k.tagName === 'filter') g.items.push(parseFilter(k))
    }
    return g
  }
  function mergeFilter(target, g) {
    if (!target.items.length && target.type === 'and') { target.type = g.type; target.items = g.items }
    else target.items.push(g)
  }
  let aliasCount = 0
  function parseLink(el, owner) {
    const ch = [...el.children]
    const link = {kind: 'link', name: el.getAttribute('name'), from: el.getAttribute('from'), to: el.getAttribute('to'),
      alias: el.getAttribute('alias') || 'zz' + (++aliasCount), linkType: el.getAttribute('link-type') || 'inner', filter: group(), links: []}
    for (const k of ch) {
      if (k.tagName === 'filter') mergeFilter(link.filter, parseFilter(k))
      else if (k.tagName === 'link-entity') parseLink(k, link)
    }
    owner.links.push(link)
    return link
  }

  // Returns the query model for a saved or system view. o: {id} is the primary key, left out of default columns.
  function parse(fetchText, layoutText, o = {}) {
    const doc = xmlDoc(fetchText, 'view FetchXML')
    const entityEl = doc.documentElement.querySelector(':scope > entity')
    if (!entityEl) throw Error('The view has no entity.')
    const q = blank(entityEl.getAttribute('name'))
    const attrs = []
    for (const el of entityEl.children) {
      if (el.tagName === 'attribute') attrs.push(el.getAttribute('name'))
      else if (el.tagName === 'order' && el.getAttribute('attribute') && !el.getAttribute('alias')) q.orders.push({attr: el.getAttribute('attribute'), desc: el.getAttribute('descending') === 'true'})
      else if (el.tagName === 'filter') mergeFilter(q.filter, parseFilter(el))
      else if (el.tagName === 'link-entity') {
        const ch = [...el.children]
        const inner = ch.find(k => k.tagName === 'link-entity')
        if (el.getAttribute('intersect') === 'true' && inner) {
          const link = parseLink(inner, q)
          Object.assign(link, {intersect: el.getAttribute('name'), ifrom: el.getAttribute('from'), ito: el.getAttribute('to')})
          continue
        }
        const shown = kids(el, 'attribute')
        const criteria = ch.some(k => k.tagName === 'filter' || k.tagName === 'link-entity')
        if (shown.length && !criteria && el.getAttribute('link-type') === 'outer') {
          const alias = el.getAttribute('alias') || 'zz' + (++aliasCount)
          q.colLinks.push({alias, name: el.getAttribute('name'), from: el.getAttribute('from'), to: el.getAttribute('to')})
          for (const a of shown) attrs.push(alias + '.' + a.getAttribute('name'))
        } else parseLink(el, q)
      }
    }
    const known = n => !n.includes('.') || q.colLinks.some(k => n.startsWith(k.alias + '.'))
    if (layoutText) {
      try {
        for (const cell of xmlDoc(layoutText, 'view layout').querySelectorAll('cell')) {
          const name = cell.getAttribute('name')
          if (name && known(name) && cell.getAttribute('ishidden') !== '1') q.columns.push({name, width: Number(cell.getAttribute('width')) || 100})
        }
      } catch {}
    }
    if (!q.columns.length) for (const n of attrs) if (n !== o.id && known(n)) q.columns.push({name: n, width: q.columns.length ? 150 : 300})
    return q
  }

  return {operators, defaultOp, opLabel, valueKind, build, layout, parse, blank, group, isEmpty, esc, OPS}
})()
