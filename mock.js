'use strict'
// Sample Dataverse: in-memory tables that answer the same Web API requests the editor sends to a live environment.
;(() => {
  const gid = (kind, n) => `00000000-0000-4000-8${String(kind).padStart(3, '0')}-${String(n).padStart(12, '0')}`
  const ME = gid(4, 1), BU = gid(6, 1)
  const FV = '@OData.Community.Display.V1.FormattedValue', LN = '@Microsoft.Dynamics.CRM.lookuplogicalname'
  const label = s => ({UserLocalizedLabel: {Label: s, LanguageCode: 1033}, LocalizedLabels: [{Label: s, LanguageCode: 1033}]})
  const owner = ['ownerid', 'Owner', 'Owner', ['systemuser', 'team']]
  const bu = ['owningbusinessunit', 'Owning Business Unit', 'Lookup', ['businessunit']]
  const stamps = [['createdon', 'Created On', 'DateTime'], ['modifiedon', 'Modified On', 'DateTime']]
  const active = [['statecode', 'Status', 'State', [[0, 'Active'], [1, 'Inactive']]], ['statuscode', 'Status Reason', 'Status', [[1, 'Active'], [2, 'Inactive']]]]

  const S = {
    account: {label: 'Account', plural: 'Accounts', set: 'accounts', id: 'accountid', name: 'name', otc: 1, af: true, attrs: [
      ['name', 'Account Name', 'String'], ['accountnumber', 'Account Number', 'String'], ['telephone1', 'Main Phone', 'String'],
      ['emailaddress1', 'Email', 'String'], ['websiteurl', 'Website', 'String'], ['address1_city', 'Address 1: City', 'String'],
      ['address1_stateorprovince', 'Address 1: State/Province', 'String'],
      ['industrycode', 'Industry', 'Picklist', [[1, 'Accounting'], [3, 'Building Supply Retail'], [7, 'Consulting'], [11, 'Distribution'], [19, 'Inbound Repair and Services'], [23, 'Manufacturing'], [33, 'Retail'], [35, 'Transportation']]],
      ['preferredchannels', 'Preferred Channels', 'MultiSelectPicklist', [[1, 'Email'], [2, 'Phone'], [3, 'Mail'], [4, 'Social']]],
      ['revenue', 'Annual Revenue', 'Money'], ['numberofemployees', 'Number of Employees', 'Integer'],
      ['primarycontactid', 'Primary Contact', 'Lookup', ['contact']], ['parentaccountid', 'Parent Account', 'Lookup', ['account']],
      owner, bu, ['creditonhold', 'Credit Hold', 'Boolean', ['No', 'Yes']], ['donotemail', 'Do not allow Emails', 'Boolean', ['Allow', 'Do Not Allow']],
      ['description', 'Description', 'Memo'], ...active, ...stamps, ['accountid', 'Account', 'Uniqueidentifier']]},
    contact: {label: 'Contact', plural: 'Contacts', set: 'contacts', id: 'contactid', name: 'fullname', otc: 2, af: true, attrs: [
      ['fullname', 'Full Name', 'String'], ['firstname', 'First Name', 'String'], ['lastname', 'Last Name', 'String'], ['jobtitle', 'Job Title', 'String'],
      ['emailaddress1', 'Email', 'String'], ['telephone1', 'Business Phone', 'String'], ['mobilephone', 'Mobile Phone', 'String'],
      ['address1_city', 'Address 1: City', 'String'], ['parentcustomerid', 'Company Name', 'Customer', ['account', 'contact']],
      ['birthdate', 'Birthday', 'DateTime'], ['gendercode', 'Gender', 'Picklist', [[1, 'Male'], [2, 'Female']]],
      ['preferredcontactmethodcode', 'Preferred Method of Contact', 'Picklist', [[1, 'Any'], [2, 'Email'], [3, 'Phone'], [4, 'Fax'], [5, 'Mail']]],
      ['donotphone', 'Do not allow Phone Calls', 'Boolean', ['Allow', 'Do Not Allow']], owner, bu, ...active, ...stamps, ['contactid', 'Contact', 'Uniqueidentifier']]},
    incident: {label: 'Case', plural: 'Cases', set: 'incidents', id: 'incidentid', name: 'title', otc: 112, af: true, attrs: [
      ['title', 'Case Title', 'String'], ['ticketnumber', 'Case Number', 'String'], ['customerid', 'Customer', 'Customer', ['account', 'contact']],
      ['primarycontactid', 'Contact', 'Lookup', ['contact']], ['prioritycode', 'Priority', 'Picklist', [[1, 'High'], [2, 'Normal'], [3, 'Low']]],
      ['caseorigincode', 'Origin', 'Picklist', [[1, 'Phone'], [2, 'Email'], [3, 'Web']]], ['casetypecode', 'Case Type', 'Picklist', [[1, 'Question'], [2, 'Problem'], [3, 'Request']]],
      ['description', 'Description', 'Memo'], owner, bu,
      ['statecode', 'Status', 'State', [[0, 'Active'], [1, 'Resolved'], [2, 'Cancelled']]],
      ['statuscode', 'Status Reason', 'Status', [[1, 'In Progress'], [2, 'On Hold'], [3, 'Waiting for Details'], [5, 'Problem Solved'], [6, 'Cancelled']]],
      ...stamps, ['incidentid', 'Case', 'Uniqueidentifier']]},
    systemuser: {label: 'User', plural: 'Users', set: 'systemusers', id: 'systemuserid', name: 'fullname', otc: 8, af: true, attrs: [
      ['fullname', 'Full Name', 'String'], ['title', 'Title', 'String'], ['internalemailaddress', 'Primary Email', 'String'],
      ['businessunitid', 'Business Unit', 'Lookup', ['businessunit']], ['isdisabled', 'Status', 'Boolean', ['Enabled', 'Disabled']],
      ...stamps, ['systemuserid', 'User', 'Uniqueidentifier']]},
    team: {label: 'Team', plural: 'Teams', set: 'teams', id: 'teamid', name: 'name', otc: 9, af: true, attrs: [
      ['name', 'Team Name', 'String'], ['businessunitid', 'Business Unit', 'Lookup', ['businessunit']], ['description', 'Description', 'Memo'], ['teamid', 'Team', 'Uniqueidentifier']]},
    businessunit: {label: 'Business Unit', plural: 'Business Units', set: 'businessunits', id: 'businessunitid', name: 'name', otc: 10, af: true, attrs: [
      ['name', 'Name', 'String'], ['businessunitid', 'Business Unit', 'Uniqueidentifier']]},
    workflow: {label: 'Process', plural: 'Processes', set: 'workflows', id: 'workflowid', name: 'name', otc: 4703, af: true, attrs: [
      ['name', 'Process Name', 'String'], ['primaryentity', 'Primary Entity', 'EntityName'],
      ['category', 'Category', 'Picklist', [[0, 'Workflow'], [1, 'Dialog'], [2, 'Business Rule'], [3, 'Action'], [4, 'Business Process Flow']]],
      ['type', 'Type', 'Picklist', [[1, 'Definition'], [2, 'Activation'], [3, 'Template']]], ['ondemand', 'Run as an on-demand process', 'Boolean', ['No', 'Yes']],
      ['statecode', 'Status', 'State', [[0, 'Draft'], [1, 'Activated']]], owner, ...stamps, ['workflowid', 'Process', 'Uniqueidentifier']]},
    userquery: {label: 'Saved View', plural: 'Saved Views', set: 'userqueries', id: 'userqueryid', name: 'name', otc: 4230, af: false, attrs: [
      ['name', 'Name', 'String'], ['description', 'Description', 'Memo'], ['returnedtypecode', 'Returned Type', 'EntityName'],
      ['fetchxml', 'Query', 'Memo'], ['layoutxml', 'Grid Layout', 'Memo'], ['querytype', 'Query Type', 'Integer'], owner, ...active, ...stamps, ['userqueryid', 'Saved View', 'Uniqueidentifier']]},
    savedquery: {label: 'View', plural: 'Views', set: 'savedqueries', id: 'savedqueryid', name: 'name', otc: 1039, af: false, attrs: [
      ['name', 'Name', 'String'], ['returnedtypecode', 'Entity Name', 'EntityName'], ['fetchxml', 'Query', 'Memo'], ['layoutxml', 'Grid Layout', 'Memo'],
      ['querytype', 'Query Type', 'Integer'], ['isdefault', 'Default', 'Boolean', ['No', 'Yes']], ...active, ['savedqueryid', 'View', 'Uniqueidentifier']]},
    accountcontact: {label: 'Account Stakeholder', plural: 'Account Stakeholders', set: 'accountcontactset', id: 'accountcontactid', name: null, otc: 10010, af: false, attrs: [
      ['accountid', 'Account', 'Uniqueidentifier'], ['contactid', 'Contact', 'Uniqueidentifier'], ['accountcontactid', 'Account Stakeholder', 'Uniqueidentifier']]},
  }
  for (const e of Object.values(S)) e.map = new Map(e.attrs.map(([key, lbl, type, extra]) => [key, {key, label: lbl, type, extra}]))
  const NN = [{SchemaName: 'accountcontact_stakeholders', Entity1LogicalName: 'account', Entity2LogicalName: 'contact', IntersectEntityName: 'accountcontact', Entity1IntersectAttribute: 'accountid', Entity2IntersectAttribute: 'contactid', IsValidForAdvancedFind: true}]
  const REL = []
  for (const [ent, e] of Object.entries(S)) for (const a of e.map.values()) {
    if (!['Lookup', 'Customer', 'Owner'].includes(a.type)) continue
    for (const t of a.extra) REL.push({SchemaName: `${t}_${ent}_${a.key}`, ReferencedEntity: t, ReferencedAttribute: S[t].id, ReferencingEntity: ent, ReferencingAttribute: a.key, IsValidForAdvancedFind: true,
      ReferencingEntityNavigationPropertyName: a.type === 'Customer' ? `${a.key}_${t}` : a.key})
  }

  // Sample records
  let seed = 11
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const pick = a => a[Math.floor(rnd() * a.length)]
  const ago = (days, hour = 9) => { const t = new Date(); t.setUTCDate(t.getUTCDate() - days); t.setUTCHours(hour, Math.floor(rnd() * 60), 0, 0); return t.toISOString().replace('.000', '') }
  const ref = (entity, id) => id ? {id, entity} : null
  const D = Object.fromEntries(Object.keys(S).map(k => [k, []]))

  D.businessunit.push({businessunitid: BU, name: 'Contoso'})
  const people = [['CRM Admin', 'System Administrator'], ['Sales User', 'Salesperson'], ['Service Admin', 'Customer Service Manager'], ['Service User', 'Customer Service Representative'], ['User One', 'Salesperson'], ['Basic Test', 'Basic User']]
  people.forEach(([name, title], i) => D.systemuser.push({systemuserid: gid(4, i + 1), fullname: name, title, internalemailaddress: name.toLowerCase().replace(' ', '.') + '@contoso.com', businessunitid: ref('businessunit', BU), isdisabled: false, createdon: ago(900 - i * 40), modifiedon: ago(30 + i)}))
  const teamNames = ['Contoso', 'Sales Team', 'Support Team']
  teamNames.forEach((name, i) => D.team.push({teamid: gid(5, i + 1), name, businessunitid: ref('businessunit', BU), description: name === 'Contoso' ? 'Default business unit team' : null}))
  const myTeams = [gid(5, 1), gid(5, 3)]
  const ownerRef = () => rnd() < .12 ? ref('team', gid(5, 2 + Math.floor(rnd() * 2))) : ref('systemuser', rnd() < .45 ? ME : gid(4, 2 + Math.floor(rnd() * 5)))

  const first = ['Northwind', 'Alpine', 'Blue Harbor', 'Cedar', 'Evergreen', 'Lakeside', 'Westport', 'Meridian', 'Fabrikam', 'Contoso', 'Litware', 'Adventure', 'Tailspin', 'Wingtip', 'Coho', 'Fourth Coffee', 'Proseware', 'Trey', 'Woodgrove', 'Lucerne', 'Humongous', 'Wide World', 'Graphic', 'City Power', 'Southridge', 'Datum', 'Relecloud', 'Bellows', 'VanArsdel', 'Consolidated', 'Lamna', 'Margie']
  const second = ['Traders', 'Supply', 'Freight', 'Retail', 'Tools', 'Textiles', 'Labs', 'Logistics']
  const cities = [['Redmond', 'WA'], ['Renton', 'WA'], ['Seattle', 'WA'], ['Dallas', 'TX'], ['Austin', 'TX'], ['Denver', 'CO'], ['Boston', 'MA'], ['Chicago', 'IL'], ['Atlanta', 'GA'], ['Portland', 'OR']]
  for (let i = 0; i < 64; i++) {
    const name = first[i % 32] + ' ' + second[(i * 3 + Math.floor(i / 32)) % 8], slug = name.toLowerCase().replace(/[^a-z]/g, '')
    const [city, st] = cities[(i * 7 + Math.floor(i / 10)) % cities.length], state = i % 11 === 5 ? 1 : 0
    D.account.push({accountid: gid(1, i + 1), name, accountnumber: 'A-' + (1000 + i * 7), telephone1: `${['425', '206', '214', '303', '617'][i % 5]}-555-0${String(100 + i).slice(-3)}`,
      emailaddress1: `info@${slug}.com`, websiteurl: `https://www.${slug}.com`, address1_city: city, address1_stateorprovince: st,
      industrycode: pick([1, 3, 7, 11, 19, 23, 33, 35]), preferredchannels: [1, 2, 3, 4].filter(() => rnd() < .35), revenue: Math.round(rnd() * 60 + 1) * 100000,
      numberofemployees: Math.round(rnd() * 2000 + 10), primarycontactid: null, parentaccountid: i > 8 && i % 9 === 0 ? ref('account', gid(1, i / 9)) : null,
      ownerid: ownerRef(), owningbusinessunit: ref('businessunit', BU), creditonhold: rnd() < .15, donotemail: rnd() < .2,
      description: i % 4 ? null : `Key account in ${city}.`, statecode: state, statuscode: state ? 2 : 1, createdon: ago(30 + Math.floor(rnd() * 700)), modifiedon: ago(Math.floor(rnd() * 25))})
  }
  const fn = ['Mira', 'Sam', 'Ava', 'Diego', 'Priya', 'Noah', 'Lena', 'Omar', 'Grace', 'Ken', 'Rosa', 'Theo', 'Ines', 'Malik', 'Yuki', 'Hana']
  const lnames = ['Shah', 'Park', 'Lee', 'Garcia', 'Patel', 'Nguyen', 'Kim', 'Haddad', 'Okafor', 'Ito', 'Silva', 'Novak']
  for (let i = 0; i < 48; i++) {
    const firstname = fn[i % fn.length], lastname = lnames[(i * 5) % lnames.length], acc = i < 44 ? D.account[(i * 3) % 64] : null
    D.contact.push({contactid: gid(2, i + 1), fullname: firstname + ' ' + lastname, firstname, lastname, jobtitle: pick(['Director', 'Manager', 'Analyst', 'Buyer', 'Owner', 'VP Operations', 'Controller']),
      emailaddress1: `${firstname}.${lastname}@example.com`.toLowerCase(), telephone1: `555-01${String(10 + i).padStart(2, '0')}`, mobilephone: i % 3 ? `555-02${String(10 + i).padStart(2, '0')}` : null,
      address1_city: acc?.address1_city || pick(cities)[0], parentcustomerid: acc ? ref('account', acc.accountid) : null,
      birthdate: i % 4 ? ago(9000 + Math.floor(rnd() * 9000), 0).slice(0, 10) + 'T00:00:00Z' : null, gendercode: rnd() < .5 ? 1 : 2,
      preferredcontactmethodcode: pick([1, 2, 3, 5]), donotphone: rnd() < .1, ownerid: ownerRef(), owningbusinessunit: ref('businessunit', BU),
      statecode: i % 13 === 7 ? 1 : 0, statuscode: i % 13 === 7 ? 2 : 1, createdon: ago(20 + Math.floor(rnd() * 600)), modifiedon: ago(Math.floor(rnd() * 40))})
    if (acc && !acc.primarycontactid) acc.primarycontactid = ref('contact', gid(2, i + 1))
  }
  const titles = ['Invoice discrepancy', 'Missing delivery', 'Return request', 'Damaged shipment', 'Billing address update', 'Portal sign-in issue', 'Rate quote question', 'Late pickup', 'Customs paperwork', 'Duplicate freight charge']
  for (let i = 0; i < 36; i++) {
    const acc = D.account[(i * 5) % 64], state = i % 6 === 2 ? 1 : i % 17 === 9 ? 2 : 0
    D.incident.push({incidentid: gid(3, i + 1), title: titles[i % titles.length], ticketnumber: `CAS-${1300 + i}-K8B${i % 10}`, customerid: i % 5 === 4 ? ref('contact', gid(2, 1 + i % 48)) : ref('account', acc.accountid),
      primarycontactid: acc.primarycontactid, prioritycode: pick([1, 2, 2, 3]), caseorigincode: pick([1, 2, 3]), casetypecode: pick([1, 2, 3]),
      description: titles[i % titles.length] + ' reported by customer.', ownerid: ownerRef(), owningbusinessunit: ref('businessunit', BU),
      statecode: state, statuscode: state === 1 ? 5 : state === 2 ? 6 : pick([1, 2, 3]), createdon: ago(Math.floor(rnd() * 120)), modifiedon: ago(Math.floor(rnd() * 10))})
  }
  for (let i = 0; i < 30; i++) D.accountcontact.push({accountcontactid: gid(10, i + 1), accountid: gid(1, 1 + (i * 2) % 64), contactid: gid(2, 1 + (i * 7) % 48)})
  ;[['Send welcome email', 'account'], ['Flag for credit review', 'account'], ['Notify case owner', 'incident'], ['Update contact preferences', 'contact']]
    .forEach(([name, primaryentity], i) => D.workflow.push({workflowid: gid(9, i + 1), name, primaryentity, category: 0, type: 1, ondemand: true, statecode: 1, ownerid: ref('systemuser', ME), createdon: ago(200), modifiedon: ago(60 - i)}))

  // System views and saved views
  const fx = (ent, attrs, order, filter = '', links = '') => `<fetch version="1.0" output-format="xml-platform" mapping="logical" distinct="false"><entity name="${ent}">${attrs.map(a => `<attribute name="${a}" />`).join('')}<attribute name="${S[ent].id}" /><order attribute="${order}" descending="false" />${filter}${links}</entity></fetch>`
  const lay = (ent, cells) => `<grid name="resultset" object="${S[ent].otc}" jump="${S[ent].name}" select="1" icon="1" preview="1"><row name="result" id="${S[ent].id}">${cells.map(([n, w]) => `<cell name="${n}" width="${w}" />`).join('')}</row></grid>`
  const cond = (a, op, v) => `<condition attribute="${a}" operator="${op}"${v == null ? '' : ` value="${v}"`} />`
  const and = (...c) => `<filter type="and">${c.join('')}</filter>`
  let sq = 0
  const sys = (ent, name, qt, cells, filter = '', isdefault = false) => D.savedquery.push({savedqueryid: gid(8, ++sq), name, returnedtypecode: ent, querytype: qt, isdefault, statecode: 0, statuscode: 1,
    fetchxml: fx(ent, cells.map(c => c[0]), cells[0][0], filter), layoutxml: lay(ent, cells)})
  const views = {
    account: [['name', 300], ['telephone1', 125], ['address1_city', 100], ['primarycontactid', 150], ['emailaddress1', 200]],
    contact: [['fullname', 300], ['parentcustomerid', 150], ['address1_city', 100], ['telephone1', 125], ['emailaddress1', 200]],
    incident: [['title', 300], ['ticketnumber', 125], ['customerid', 150], ['prioritycode', 100], ['createdon', 125]],
    systemuser: [['fullname', 300], ['title', 150], ['businessunitid', 150]],
    team: [['name', 300], ['businessunitid', 150]],
  }
  const nouns = {account: 'Accounts', contact: 'Contacts', incident: 'Cases', systemuser: 'Users', team: 'Teams'}
  for (const [ent, cells] of Object.entries(views)) {
    const n = nouns[ent], one = S[ent].label
    if (S[ent].map.has('statecode')) {
      sys(ent, `Active ${n}`, 0, cells, and(cond('statecode', 'eq', 0)), true)
      sys(ent, `My Active ${n}`, 0, cells, and(cond('ownerid', 'eq-userid'), cond('statecode', 'eq', 0)))
      sys(ent, ent === 'incident' ? 'Resolved Cases' : `Inactive ${n}`, 0, cells, and(cond('statecode', 'eq', 1)))
    } else sys(ent, `All ${n}`, 0, cells, '', true)
    sys(ent, `${one} Advanced Find View`, 1, cells)
    sys(ent, `${one} Lookup View`, 64, cells.slice(0, 4))
  }
  let uq = 0
  const mine = (ent, name, filter, state = 0, days = 3) => D.userquery.push({userqueryid: gid(7, ++uq), name, description: null, returnedtypecode: ent, querytype: 0,
    fetchxml: fx(ent, views[ent].map(c => c[0]), views[ent][0][0], filter), layoutxml: lay(ent, views[ent]), ownerid: ref('systemuser', ME),
    statecode: state, statuscode: state ? 2 : 1, createdon: ago(days + 20), modifiedon: ago(days, 15)})
  mine('account', 'Accounts in Redmond', and(cond('address1_city', 'eq', 'Redmond')))
  mine('account', 'Accounts in Renton', and(cond('address1_city', 'eq', 'Renton')))
  mine('account', 'Dallas accounts', and(cond('address1_city', 'eq', 'Dallas'), cond('statecode', 'eq', 0)), 0, 12)
  mine('account', 'Old pipeline review', and(cond('createdon', 'olderthan-x-months', 12)), 1, 80)
  mine('incident', 'High priority cases', and(cond('prioritycode', 'eq', 1), cond('statecode', 'eq', 0)), 0, 6)
  const shares = new Map([[gid(7, 1), [{type: 'systemuser', id: gid(4, 6), mask: ['ReadAccess']}]]])

  // Values and formatting
  const byEntity = e => { if (!S[e]) throw Error(`Sample data has no table named ${e}.`); return S[e] }
  const bySet = set => Object.keys(S).find(k => S[k].set === set)
  const idOf = v => v == null ? null : String(typeof v === 'object' ? v.id : v).toLowerCase().replace(/[{}]/g, '')
  const nameOf = r => { const e = S[r.entity], row = D[r.entity]?.find(x => x[e.id] === r.id); return row ? row[e.name] ?? '' : '' }
  const optLabel = (a, v) => a.extra.find(o => o[0] === Number(v))?.[1] ?? String(v)
  const two = n => String(n).padStart(2, '0')
  const fmtDate = iso => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${d.getHours() % 12 || 12}:${two(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}` }
  function put(out, key, a, v) {
    if (v == null || Array.isArray(v) && !v.length) return
    switch (a?.type) {
      case 'Lookup': case 'Customer': case 'Owner': out[key] = v.id; out[key + FV] = nameOf(v); out[key + LN] = v.entity; break
      case 'Picklist': case 'State': case 'Status': out[key] = v; out[key + FV] = optLabel(a, v); break
      case 'MultiSelectPicklist': out[key] = v.join(','); out[key + FV] = v.map(x => optLabel(a, x)).join('; '); break
      case 'Boolean': out[key] = v; out[key + FV] = a.extra[v ? 1 : 0]; break
      case 'Money': out[key] = v; out[key + FV] = '$' + v.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}); break
      case 'Integer': case 'BigInt': case 'Decimal': case 'Double': out[key] = v; out[key + FV] = v.toLocaleString('en-US'); break
      case 'DateTime': out[key] = v; out[key + FV] = fmtDate(v); break
      default: out[key] = v
    }
  }
  const lookupKey = (a, k) => ['Lookup', 'Customer', 'Owner'].includes(a?.type) ? `_${k}_value` : k

  // FetchXML evaluation
  const startOf = (d, unit) => { const t = new Date(d); t.setHours(0, 0, 0, 0); if (unit === 'week') t.setDate(t.getDate() - t.getDay()); if (unit === 'month') t.setDate(1); if (unit === 'year') t.setMonth(0, 1); return t }
  const add = (d, unit, n) => { const t = new Date(d); if (unit === 'minutes') t.setMinutes(t.getMinutes() + n); if (unit === 'hours') t.setHours(t.getHours() + n); if (unit === 'days') t.setDate(t.getDate() + n); if (unit === 'weeks') t.setDate(t.getDate() + 7 * n); if (unit === 'months') t.setMonth(t.getMonth() + n); if (unit === 'years') t.setFullYear(t.getFullYear() + n); return t }
  const quarter = d => Math.floor(d.getMonth() / 3)
  function likeRe(p) {
    let s = ''
    for (let i = 0; i < p.length; i++) {
      const ch = p[i]
      if (ch === '%') s += '.*'
      else if (ch === '_') s += '.'
      else if (ch === '[') { const end = p.indexOf(']', i + 2); const cls = p.slice(i + 1, end); s += cls.length === 1 ? cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '[' + cls + ']'; i = end }
      else s += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    }
    return RegExp('^' + s + '$', 'is')
  }
  function matchCond(c, ent, row) {
    const name = c.getAttribute('attribute'), op = c.getAttribute('operator'), a = S[ent].map.get(name)
    if (!a) throw Error(`Sample data has no column named ${name} on ${ent}.`)
    const v = row[name], has = v != null && v !== '' && !(Array.isArray(v) && !v.length)
    const vals = c.hasAttribute('value') ? [c.getAttribute('value')] : [...c.children].filter(x => x.tagName === 'value').map(x => x.textContent.trim())
    const isLookup = ['Lookup', 'Customer', 'Owner', 'Uniqueidentifier'].includes(a.type)
    const same = x => isLookup ? idOf(v) === idOf(x) : a.type === 'Boolean' ? Number(Boolean(v)) === (x === 'true' ? 1 : x === 'false' ? 0 : Number(x))
      : typeof v === 'number' ? v === Number(x) : a.type === 'EntityName' ? v === x || String(S[v]?.otc) === x : String(v).toLowerCase() === String(x).toLowerCase()
    const date = has && a.type === 'DateTime' ? new Date(v) : null, now = new Date()
    const num = x => a.type === 'DateTime' ? new Date(x).getTime() : Number(x)
    const cmp = has ? (a.type === 'DateTime' ? date.getTime() : Number(v)) : null
    const within = (from, to) => has && date >= from && date < to
    const day = x => startOf(new Date(x + (x.length === 10 ? 'T00:00:00' : '')), 'day')
    const n = Number(vals[0])
    let m
    switch (op) {
      case 'null': return !has
      case 'not-null': return has
      case 'eq': case 'in': return has && vals.some(same)
      case 'ne': case 'neq': case 'not-in': return has && !vals.some(same)
      case 'like': return has && likeRe(vals[0]).test(String(v))
      case 'not-like': return has && !likeRe(vals[0]).test(String(v))
      case 'begins-with': return has && String(v).toLowerCase().startsWith(vals[0].toLowerCase())
      case 'not-begin-with': return has && !String(v).toLowerCase().startsWith(vals[0].toLowerCase())
      case 'ends-with': return has && String(v).toLowerCase().endsWith(vals[0].toLowerCase())
      case 'not-end-with': return has && !String(v).toLowerCase().endsWith(vals[0].toLowerCase())
      case 'gt': return has && cmp > num(vals[0])
      case 'ge': return has && cmp >= num(vals[0])
      case 'lt': return has && cmp < num(vals[0])
      case 'le': return has && cmp <= num(vals[0])
      case 'on': return within(day(vals[0]), add(day(vals[0]), 'days', 1))
      case 'on-or-after': return has && date >= day(vals[0])
      case 'on-or-before': return has && date < add(day(vals[0]), 'days', 1)
      case 'today': return within(startOf(now, 'day'), add(startOf(now, 'day'), 'days', 1))
      case 'yesterday': return within(add(startOf(now, 'day'), 'days', -1), startOf(now, 'day'))
      case 'tomorrow': return within(add(startOf(now, 'day'), 'days', 1), add(startOf(now, 'day'), 'days', 2))
      case 'last-seven-days': return within(add(startOf(now, 'day'), 'days', -7), now)
      case 'next-seven-days': return within(now, add(startOf(now, 'day'), 'days', 8))
      case 'eq-userid': return idOf(v) === ME
      case 'ne-userid': return has && idOf(v) !== ME
      case 'eq-userteams': return myTeams.includes(idOf(v))
      case 'eq-useroruserteams': return idOf(v) === ME || myTeams.includes(idOf(v))
      case 'eq-businessid': return idOf(v) === BU
      case 'ne-businessid': return has && idOf(v) !== BU
      case 'contain-values': return has && vals.some(x => v.includes(Number(x)))
      case 'not-contain-values': return !has || !vals.some(x => v.includes(Number(x)))
      case 'in-fiscal-year': return has && date.getFullYear() === n
      case 'in-fiscal-period': return has && quarter(date) + 1 === n
      case 'in-fiscal-period-and-year': return has && date.getFullYear() === Number(vals[1]) && quarter(date) + 1 === n
      case 'in-or-before-fiscal-period-and-year': return has && (date.getFullYear() < Number(vals[1]) || date.getFullYear() === Number(vals[1]) && quarter(date) + 1 <= n)
      case 'in-or-after-fiscal-period-and-year': return has && (date.getFullYear() > Number(vals[1]) || date.getFullYear() === Number(vals[1]) && quarter(date) + 1 >= n)
    }
    if ((m = /^(this|last|next)-(week|month|year)$/.exec(op))) {
      const from = add(startOf(now, m[2]), m[2] + 's', m[1] === 'last' ? -1 : m[1] === 'next' ? 1 : 0)
      return within(from, add(from, m[2] + 's', 1))
    }
    if ((m = /^(this|last|next)-fiscal-(year|period)$/.exec(op))) {
      const shift = m[1] === 'last' ? -1 : m[1] === 'next' ? 1 : 0
      if (m[2] === 'year') return has && date.getFullYear() === now.getFullYear() + shift
      const from = new Date(now.getFullYear(), quarter(now) * 3 + shift * 3, 1)
      return within(from, add(from, 'months', 3))
    }
    if ((m = /^(last|next)-x-(fiscal-)?(hours|days|weeks|months|years|periods)$/.exec(op))) {
      const unit = m[3] === 'periods' ? 'months' : m[3], k = m[3] === 'periods' ? n * 3 : n
      return m[1] === 'last' ? within(add(now, unit, -k), now) : within(now, add(now, unit, k))
    }
    if ((m = /^olderthan-x-(minutes|hours|days|weeks|months|years)$/.exec(op))) return has && date < add(now, m[1], -n)
    throw Error(`Sample data does not support the ${op} operator.`)
  }
  const kidsOf = (el, tag) => [...el.children].filter(k => k.tagName === tag)
  function matchFilter(f, ent, row) {
    const items = [...f.children].filter(k => k.tagName === 'condition' || k.tagName === 'filter')
    if (!items.length) return true
    const test = k => k.tagName === 'filter' ? matchFilter(k, ent, row) : matchCond(k, ent, row)
    return f.getAttribute('type') === 'or' ? items.some(test) : items.every(test)
  }
  const related = (link, row) => { const key = idOf(row[link.getAttribute('to')]); return key ? D[link.getAttribute('name')].filter(r => idOf(r[link.getAttribute('from')]) === key) : [] }
  function matchEntity(el, ent, row) {
    for (const k of el.children) {
      if (k.tagName === 'filter' && !matchFilter(k, ent, row)) return false
      if (k.tagName === 'link-entity' && (k.getAttribute('link-type') || 'inner') === 'inner') {
        const name = k.getAttribute('name'); byEntity(name)
        if (!related(k, row).some(r => matchEntity(k, name, r))) return false
      }
    }
    return true
  }
  function sortValue(a, v) {
    if (v == null) return ''
    if (['Lookup', 'Customer', 'Owner'].includes(a?.type)) return nameOf(v).toLowerCase()
    return typeof v === 'string' ? v.toLowerCase() : Number(v)
  }
  function evalFetch(xml) {
    const doc = new DOMParser().parseFromString(xml, 'application/xml')
    if (doc.querySelector('parsererror')) throw Error('The FetchXML is not valid XML.')
    const f = doc.documentElement, el = f.querySelector(':scope > entity'), ent = el.getAttribute('name'), e = byEntity(ent)
    const count = Number(f.getAttribute('count')) || 5000, page = Number(f.getAttribute('page')) || 1
    let rows = D[ent].filter(r => matchEntity(el, ent, r))
    const orders = kidsOf(el, 'order').map(o => [o.getAttribute('attribute'), o.getAttribute('descending') === 'true'])
    rows.sort((x, y) => {
      for (const [k, desc] of orders) {
        const a = e.map.get(k), p = sortValue(a, x[k]), q = sortValue(a, y[k])
        if (p < q) return desc ? 1 : -1
        if (p > q) return desc ? -1 : 1
      }
      return 0
    })
    const total = rows.length
    rows = rows.slice((page - 1) * count, page * count)
    const all = kidsOf(el, 'all-attributes').length > 0
    const names = all ? [...e.map.keys()] : kidsOf(el, 'attribute').map(a => a.getAttribute('name'))
    const cols = kidsOf(el, 'link-entity').filter(k => kidsOf(k, 'attribute').length)
    const value = rows.map(r => {
      const out = {}
      for (const k of new Set([...names, e.id])) { const a = e.map.get(k); if (!a) throw Error(`Sample data has no column named ${k} on ${ent}.`); put(out, lookupKey(a, k), a, r[k]) }
      for (const k of cols) {
        const other = related(k, r)[0], le = byEntity(k.getAttribute('name')), alias = k.getAttribute('alias')
        for (const at of kidsOf(k, 'attribute')) { const n = at.getAttribute('name'); put(out, alias + '.' + n, le.map.get(n), other?.[n]) }
      }
      return out
    })
    const res = {value, '@Microsoft.Dynamics.CRM.morerecords': page * count < total}
    if (f.getAttribute('returntotalrecordcount') === 'true') Object.assign(res, {'@Microsoft.Dynamics.CRM.totalrecordcount': total, '@Microsoft.Dynamics.CRM.totalrecordcountlimitexceeded': false})
    return res
  }

  // OData queries ($select, simple $filter with eq/and, $orderby)
  function project(ent, r, select) {
    const e = S[ent], out = {}
    const names = select ? select.split(',').map(s => s.trim().replace(/^_(.*)_value$/, '$1')) : [...e.map.keys()]
    for (const k of new Set([...names, e.id])) { const a = e.map.get(k); if (a) put(out, lookupKey(a, k), a, r[k]) }
    return out
  }
  function odata(ent, params) {
    let rows = D[ent].slice()
    const filter = params.get('$filter')
    if (filter) for (const part of filter.split(/\s+and\s+/i)) {
      const m = /^\s*(\w+)\s+eq\s+(.+?)\s*$/.exec(part)
      if (!m) throw Error('Sample data supports only eq filters joined by and.')
      const k = m[1].replace(/^_(.*)_value$/, '$1'), raw = m[2]
      const want = raw.startsWith("'") ? raw.slice(1, -1).replaceAll("''", "'") : raw === 'true' ? true : raw === 'false' ? false : raw === 'null' ? null : Number(raw)
      rows = rows.filter(r => { const v = r[k]; return want === null ? v == null : typeof v === 'object' && v ? idOf(v) === idOf(want) : v === want })
    }
    const order = params.get('$orderby')
    if (order) { const [k, dir] = order.split(' '); rows.sort((x, y) => String(x[k] ?? '').localeCompare(String(y[k] ?? '')) * (dir === 'desc' ? -1 : 1)) }
    const top = Number(params.get('$top')) || rows.length
    return {value: rows.slice(0, top).map(r => project(ent, r, params.get('$select')))}
  }

  // Metadata
  const entityDef = (k, e) => ({LogicalName: k, DisplayName: label(e.label), DisplayCollectionName: label(e.plural), EntitySetName: e.set, PrimaryIdAttribute: e.id,
    PrimaryNameAttribute: e.name, ObjectTypeCode: e.otc, IsValidForAdvancedFind: e.af})
  function attributeDefs(k, cast, params) {
    const e = byEntity(k)
    let list = [...e.map.values()]
    const wanted = [...(params.get('$filter') || '').matchAll(/LogicalName eq '(\w+)'/g)].map(m => m[1])
    if (wanted.length) list = list.filter(a => wanted.includes(a.key))
    const typeOf = a => a.type === 'MultiSelectPicklist' ? 'Virtual' : a.type
    const opts = a => a.extra.map(([v, l]) => ({Value: v, Label: label(l)}))
    if (!cast) return {value: list.map(a => ({LogicalName: a.key, DisplayName: label(a.label), AttributeType: typeOf(a), AttributeTypeName: {Value: a.type + 'Type'},
      IsValidForRead: true, IsValidForAdvancedFind: {Value: !['fetchxml', 'layoutxml'].includes(a.key)}, AttributeOf: null,
      IsValidForUpdate: a.type !== 'Uniqueidentifier' && !['createdon', 'modifiedon', 'createdby', 'modifiedby'].includes(a.key)}))}
    if (cast === 'DateTimeAttributeMetadata') return {value: list.filter(a => a.type === 'DateTime').map(a => a.key === 'birthdate'
      ? {LogicalName: a.key, Format: 'DateOnly', DateTimeBehavior: {Value: 'DateOnly'}} : {LogicalName: a.key, Format: 'DateAndTime', DateTimeBehavior: {Value: 'UserLocal'}})}
    const kinds = {LookupAttributeMetadata: ['Lookup', 'Customer', 'Owner'], PicklistAttributeMetadata: ['Picklist'], StateAttributeMetadata: ['State'], StatusAttributeMetadata: ['Status'], BooleanAttributeMetadata: ['Boolean'], MultiSelectPicklistAttributeMetadata: ['MultiSelectPicklist']}[cast]
    if (!kinds) throw Error(`Sample data does not support ${cast}.`)
    return {value: list.filter(a => kinds.includes(a.type)).map(a => cast === 'LookupAttributeMetadata' ? {LogicalName: a.key, Targets: a.extra}
      : cast === 'BooleanAttributeMetadata' ? {LogicalName: a.key, OptionSet: {FalseOption: {Value: 0, Label: label(a.extra[0])}, TrueOption: {Value: 1, Label: label(a.extra[1])}}}
      : {LogicalName: a.key, OptionSet: {Options: opts(a)}, GlobalOptionSet: null})}
  }
  function relationshipDefs(k) {
    byEntity(k)
    return {LogicalName: k, ManyToOneRelationships: REL.filter(r => r.ReferencingEntity === k), OneToManyRelationships: REL.filter(r => r.ReferencedEntity === k),
      ManyToManyRelationships: NN.filter(r => r.Entity1LogicalName === k || r.Entity2LogicalName === k)}
  }

  // Writes
  function applyBody(ent, row, body) {
    const e = S[ent]
    for (const [k, v] of Object.entries(body)) {
      const bind = /^(\w+)@odata\.bind$/.exec(k)
      if (bind) {
        const m = /^\/?(\w+)\(([^)]+)\)$/.exec(v)
        const target = m && bySet(m[1])
        if (!target) throw Error(`Sample data could not resolve ${v}.`)
        // Lookups are bound by navigation property, like Dataverse (Customer columns have one per target table)
        const rel = REL.find(r => r.ReferencingEntity === ent && r.ReferencingEntityNavigationPropertyName === bind[1])
        const attr = rel ? rel.ReferencingAttribute : bind[1]
        if (rel && rel.ReferencedEntity !== target) throw Error(`A record of type '${target}' can't be bound to ${bind[1]}.`)
        if (!e.map.has(attr)) throw Error(`Sample data has no navigation property named ${bind[1]} on ${ent}.`)
        findRow(target, m[2])
        row[attr] = ref(target, idOf(m[2]))
        continue
      }
      const a = e.map.get(k)
      if (!a) throw Error(`Sample data has no column named ${k} on ${ent}.`)
      row[k] = v
    }
    if (e.map.has('modifiedon')) row.modifiedon = new Date().toISOString().replace(/\.\d+Z$/, 'Z')
  }
  const findRow = (ent, id) => { const r = D[ent].find(x => idOf(x[S[ent].id]) === idOf(id)); if (!r) throw Error('The record was not found. It may have been deleted.'); return r }
  const principalOf = p => { const type = (p['@odata.type'] || '').split('.').pop(); return {type, id: idOf(p[type + 'id'] || p.ownerid)} }
  const targetOf = t => { const ent = (t['@odata.type'] || '').split('.').pop(); return {ent, id: idOf(t[S[ent]?.id])} }
  const maskOf = m => String(m).split(/\s*,\s*/).filter(Boolean)
  let created = 100

  async function api(path, opts = {}) {
    await new Promise(r => setTimeout(r, 60))
    const method = (opts.method || 'GET').toUpperCase()
    const at = path.indexOf('?'), p = at < 0 ? path : path.slice(0, at), params = new URLSearchParams(at < 0 ? '' : path.slice(at + 1))
    const body = typeof opts.body === 'string' ? JSON.parse(opts.body) : opts.body || {}
    const copy = x => JSON.parse(JSON.stringify(x))
    let m
    if (p === 'WhoAmI') return {UserId: ME, BusinessUnitId: BU, OrganizationId: gid(99, 1)}
    if (p === 'EntityDefinitions') return {value: Object.entries(S).map(([k, e]) => entityDef(k, e))}
    if ((m = /^EntityDefinitions\(LogicalName='(\w+)'\)\/Attributes(?:\/Microsoft\.Dynamics\.CRM\.(\w+))?$/.exec(p))) return copy(attributeDefs(m[1], m[2], params))
    if ((m = /^EntityDefinitions\(LogicalName='(\w+)'\)$/.exec(p))) return copy(relationshipDefs(m[1]))
    if ((m = /^EntityDefinitions\(LogicalName='(\w+)'\)\/ManyToOneRelationships$/.exec(p))) return copy({value: relationshipDefs(m[1]).ManyToOneRelationships})
    if ((m = /^(\w+)\(([^)]+)\)\/(\w+)\/\$ref$/.exec(p)) && method === 'DELETE') {
      const ent = bySet(m[1]), row = findRow(ent, m[2]), rel = REL.find(r => r.ReferencingEntity === ent && r.ReferencingEntityNavigationPropertyName === m[3])
      if (!rel) throw Error(`Sample data has no navigation property named ${m[3]} on ${ent}.`)
      if (row[rel.ReferencingAttribute]?.entity === rel.ReferencedEntity) row[rel.ReferencingAttribute] = null
      return {}
    }
    if (p === 'RetrieveMetadataChanges(Query=@q)') {
      const q = JSON.parse(params.get('@q'))
      const values = c => { const v = c.Value; if (!v || !String(v.Type).endsWith('[]')) throw Error('Sample data expects In conditions with array values.'); return JSON.parse(v.Value) }
      const tables = values(q.Criteria.Conditions.find(c => c.PropertyName === 'LogicalName' && c.ConditionOperator === 'In'))
      const cols = values(q.AttributeQuery.Criteria.Conditions.find(c => c.PropertyName === 'LogicalName' && c.ConditionOperator === 'In'))
      return {EntityMetadata: tables.filter(t => S[t]).map(t => ({LogicalName: t, Attributes: [...S[t].map.values()].filter(a => cols.includes(a.key)).map(a => ({LogicalName: a.key, DisplayName: label(a.label)}))})), DeletedMetadata: {}, ServerVersionStamp: '1'}
    }
    if (p === 'GrantAccess' || p === 'ModifyAccess') {
      const t = targetOf(body.Target), pr = principalOf(body.PrincipalAccess.Principal), list = shares.get(t.id) || []
      findRow(t.ent, t.id)
      const hit = list.find(x => x.id === pr.id), mask = maskOf(body.PrincipalAccess.AccessMask)
      if (hit) hit.mask = p === 'GrantAccess' ? [...new Set([...hit.mask, ...mask])] : mask
      else list.push({...pr, mask})
      shares.set(t.id, list)
      return {}
    }
    if (p === 'RevokeAccess') {
      const t = targetOf(body.Target), pr = principalOf(body.Revokee)
      shares.set(t.id, (shares.get(t.id) || []).filter(x => x.id !== pr.id))
      return {}
    }
    if (p.startsWith('RetrieveSharedPrincipalsAndAccess')) {
      const id = idOf(/\(([0-9a-f-]{36})\)/i.exec(params.get('@tid') || '')?.[1])
      return {PrincipalAccesses: (shares.get(id) || []).map(x => ({AccessMask: x.mask.join(', '), Principal: {'@odata.type': '#Microsoft.Dynamics.CRM.' + x.type, ownerid: x.id}}))}
    }
    if ((m = /^workflows\(([^)]+)\)\/Microsoft\.Dynamics\.CRM\.ExecuteWorkflow$/.exec(p))) {
      const w = findRow('workflow', m[1])
      if (w.name === 'Flag for credit review') applyBody('account', findRow('account', body.EntityId), {creditonhold: true})
      return {id: gid(11, ++created)}
    }
    if ((m = /^(\w+)\(([^)]+)\)$/.exec(p))) {
      const ent = bySet(m[1])
      if (!ent) throw Error(`Sample data has no table for ${m[1]}.`)
      const row = findRow(ent, m[2])
      if (method === 'GET') return project(ent, row, params.get('$select'))
      if (method === 'PATCH') { applyBody(ent, row, body); return {} }
      if (method === 'DELETE') { D[ent].splice(D[ent].indexOf(row), 1); return {} }
    }
    if ((m = /^(\w+)$/.exec(p))) {
      const ent = bySet(m[1])
      if (!ent) throw Error(`Sample data has no table for ${m[1]}.`)
      if (method === 'POST') {
        const e = S[ent], row = {[e.id]: gid(7, ++created), createdon: new Date().toISOString().replace(/\.\d+Z$/, 'Z')}
        if (e.map.has('ownerid')) row.ownerid = ref('systemuser', ME)
        if (e.map.has('statecode')) Object.assign(row, {statecode: 0, statuscode: 1})
        applyBody(ent, row, body)
        D[ent].push(row)
        return project(ent, row, params.get('$select'))
      }
      if (params.has('fetchXml')) return copy(evalFetch(params.get('fetchXml')))
      return copy(odata(ent, params))
    }
    throw Error('Sample data does not support this request: ' + p)
  }

  globalThis.SampleDataverse = {api, userId: ME, businessUnitId: BU, userName: 'CRM Admin'}
  if (typeof connection !== 'undefined' && connection.demo) Object.assign(connection, globalThis.SampleDataverse)
})()
