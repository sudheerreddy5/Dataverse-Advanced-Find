'use strict'
// Signs in with the Dynamics 365 session this browser already has. Nothing is stored except environment URLs.
const connection = (() => {
  const get=id=>document.getElementById(id)
  const guid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
  const state={demo:false,originUrl:null,api}
  // Requests carry formatted values, lookup names and paging annotations. Writes send JSON bodies.
  function request(opts,extra){
    const {Prefer,...more}=opts.headers||{}
    const prefer=['odata.include-annotations="*"',Prefer].filter(Boolean).join(',')
    const headers={Accept:'application/json','OData-MaxVersion':'4.0','OData-Version':'4.0',...more,...extra,Prefer:prefer}
    if(opts.body!==undefined)headers['Content-Type']='application/json; charset=utf-8'
    const method=opts.method||'GET'
    return {method,headers,cache:'no-store',body:opts.body===undefined?undefined:JSON.stringify(opts.body),signal:AbortSignal.timeout(method==='GET'?30000:60000)}
  }
  async function read(response){
    const text=await response.text()
    let data={}
    if(text){try{data=JSON.parse(text)}catch{if(!response.ok)throw Error('Dynamics returned HTTP '+response.status)}}
    if(!response.ok)throw Error(data.error?.message||'Dynamics returned HTTP '+response.status)
    const id=response.headers.get('OData-EntityId')
    if(id)data.entityId=id
    return data
  }
  // Dataverse service protection limits answer 429 (or 503) with Retry-After. Wait and retry up to three times.
  async function send(url,init,attempt=0){
    const response=await fetch(url,init())
    if((response.status===429||response.status===503)&&attempt<3){
      const wait=Math.min(60,Number(response.headers.get('Retry-After'))||2**attempt*2)
      await new Promise(resolve=>setTimeout(resolve,wait*1000))
      return send(url,init,attempt+1)
    }
    return response
  }
  async function sessionRequest(path,opts={}){
    const response=await send(state.originUrl+'/api/data/v9.2/'+path,()=>({...request(opts),credentials:'include',redirect:'manual'}))
    if(response.type==='opaqueredirect'||response.status===401||response.headers.get('content-type')?.includes('text/html')){
      throw Object.assign(Error('Your Dynamics 365 sign-in has ended. Choose Disconnect at the top right, then sign in again.'),{login:true})
    }
    return read(response)
  }
  // Browser-session sign-in: use the Dynamics 365 sign-in this browser already has. If there is none, open a small
  // Microsoft sign-in window, close it as soon as the session works, and bring the Advanced Find tab back to the front.
  async function connectSession(org){
    if(!await chrome.permissions.request({origins:[org+'/*']}))throw Error('To sign in, allow access to your environment when Chrome asks.')
    try{return await sessionRequest('WhoAmI')}
    catch(error){if(!error.login)throw error}
    get('status').textContent='Sign in with Microsoft in the window that opened. You\'ll come back here automatically.'
    const me=await chrome.tabs.getCurrent().catch(()=>null)
    const popup=await chrome.windows.create({url:org+'/main.aspx',type:'popup',width:520,height:720,focused:true})
    const deadline=Date.now()+180000
    let landed=0
    try{
      while(Date.now()<deadline){
        await new Promise(resolve=>setTimeout(resolve,1500))
        try{return await sessionRequest('WhoAmI')}
        catch(error){if(!error.login)throw error}
        const win=await chrome.windows.get(popup.id,{populate:true}).catch(()=>null)
        if(!win)throw Error('The Microsoft sign-in window was closed before sign-in finished. Choose Sign in with Microsoft to try again.')
        landed=(win.tabs?.[0]?.url||'').startsWith(org+'/')?landed+1:0
        if(landed>=5)throw Error('You\'re signed in to Dynamics 365, but this browser won\'t share that sign-in with the extension, usually because third-party cookies are blocked. In your browser\'s cookie settings, allow third-party cookies for [*.]dynamics.com, then try again.')
      }
      throw Error('Sign-in timed out. Choose Sign in with Microsoft to try again.')
    }finally{
      chrome.windows.remove(popup.id).catch(()=>{})
      if(me){chrome.windows.update(me.windowId,{focused:true}).catch(()=>{});chrome.tabs.update(me.id,{active:true}).catch(()=>{})}
    }
  }
  function api(path,opts={}){
    return sessionRequest(path,opts)
  }
  function start(){
    document.body.classList.remove('connecting')
    for(const file of ['fetchxml.js','ui.js','xlsx.js',...(state.demo?['mock.js']:[]),'app.js']){
      const script=document.createElement('script')
      script.src=file
      script.async=false
      document.head.append(script)
    }
  }
  // Development only: opened outside the extension (a local file or test server), run against the built-in sample data.
  // mock.js is not part of the published package.
  if(location.protocol!=='chrome-extension:'&&!globalThis.chrome?.permissions){state.demo=true;start();return state}
  const manifest=chrome.runtime.getManifest()
  function needsReload(){
    get('error').textContent='Chrome or Edge needs to reload the extension permissions. Finish any open queries, reload the extension, then open it again from the toolbar.'
    get('reload').hidden=false
    get('signin').disabled=true
  }
  get('reload').onclick=()=>chrome.runtime.reload()
  get('build').textContent=manifest.version
  if(!manifest.optional_host_permissions?.includes('https://*.dynamics.com/*')){
    needsReload()
    get('login').onsubmit=event=>event.preventDefault()
    return state
  }
  // Accept "contoso", "contoso.crm4.dynamics.com" or any link into the environment, and keep only its root.
  function normalize(raw){
    let value=raw.trim().toLowerCase()
    if(!value)return ''
    if(!/^[a-z][a-z0-9+.-]*:\/\//.test(value))value='https://'+value
    try{
      let host=new URL(value).hostname
      if(!host.includes('.'))host+='.crm.dynamics.com'
      return 'https://'+host
    }catch{return value}
  }
  const recent=JSON.parse(localStorage.getItem('recent')||'[]')
  const previous=localStorage.getItem('org')
  if(previous&&!recent.includes(previous))recent.unshift(previous)
  get('recentlist').replaceChildren(...recent.map(url=>new Option(url)))
  if(previous)get('org').value=previous
  function finish(user,org){
    if(!guid.test(user?.UserId))throw Error('Dataverse could not verify your user.')
    state.userId=user.UserId
    state.businessUnitId=user.BusinessUnitId
    localStorage.setItem('recent',JSON.stringify([org,...recent.filter(url=>url!==org)].slice(0,10)))
    localStorage.setItem('org',org)
    // Earlier versions kept app-registration IDs; they're no longer used.
    for(const key of Object.keys(localStorage))if(/^(client|tenant|method|profile:)/.test(key))localStorage.removeItem(key)
    if(location.search)history.replaceState(null,'',location.pathname)
    start()
  }

  get('login').onsubmit=async event=>{
    event.preventDefault()
    if(get('signin').disabled)return
    const org=normalize(get('org').value)
    const controls=[...get('login').elements]
    controls.forEach(c=>c.disabled=true)
    get('error').textContent=''
    const label=get('signin').textContent
    get('signin').textContent='Signing in…'
    try{
      if(!org)throw Error('Enter your environment URL, for example contoso.crm.dynamics.com.')
      if(!/^https:\/\/[a-z0-9-]+\.crm\d*\.dynamics\.com$/.test(org))throw Error('That isn\'t a Dynamics 365 environment URL. Use the address you open Dynamics 365 with, for example contoso.crm.dynamics.com.')
      get('org').value=org
      state.originUrl=org
      finish(await connectSession(org),org)
    }catch(error){
      state.originUrl=null
      if(/permissions specified in the manifest/i.test(error.message))needsReload()
      else get('error').textContent=error.message
    }finally{
      controls.forEach(c=>c.disabled=false)
      if(!get('reload').hidden)get('signin').disabled=true
      get('signin').textContent=label
      get('status').textContent=''
    }
  }

  // Reconnect without showing the sign-in page when the last environment's browser session still works.
  ;(async()=>{
    const ask=new URLSearchParams(location.search).has('signin')
    if(ask||!previous)return
    if(!await chrome.permissions.contains({origins:[previous+'/*']}).catch(()=>false))return
    get('signin-form').hidden=true
    get('checking').hidden=false
    get('checkhost').textContent=new URL(previous).hostname
    state.originUrl=previous
    try{finish(await sessionRequest('WhoAmI'),previous)}
    catch{
      state.originUrl=null
      get('checking').hidden=true
      get('signin-form').hidden=false
      get('signin').focus()
    }
  })()
  get('cancelauto').onclick=()=>{location.href='index.html?signin=1'}
  return state
})()
