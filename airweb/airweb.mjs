#!/usr/bin/env node
import {compileDocument} from './document.mjs'
import {readFileSync, writeFileSync, mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {expand} from './compact.mjs'
import {renderScenes} from './scene.mjs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const escapeHTML = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const integer = /^(0|[1-9]\d*)$/
function literal(s) {
  if (!integer.test(s) || BigInt(s) > 9223372036854775807n)
    throw Error('expected a nonnegative i64 literal')
  return s
}

// Each handler is a pure function of the current state, in declaration order.
function kernel(names, expression, wasm) {
  const types = 'i'.repeat(names.length)
  let code = 'A1Fi'+types+':B'+types+':'
  let next = names.length
  function operand(token) {
    const index = names.indexOf(token)
    if (index >= 0) return index
    if (!integer.test(token)) throw Error('unknown state '+token)
    code += 'ki'+literal(token)+';'
    return next++
  }
  const match = /^(\w+)(?:\s*([-+*])\s*(\w+))?$/.exec(expression)
  if (!match) throw Error('expected a value or one binary operation')
  const [,left,op,right] = match
  if(op&&integer.test(left)&&integer.test(right)){
    const a=BigInt(literal(left)),b=BigInt(literal(right))
    const folded=BigInt.asIntN(64,op==='+'?a+b:op==='-'?a-b:a*b)
    if(!wasm)return folded+'n'
  }
  if (!wasm) {
    const ref = token => names.includes(token) ? 's['+names.indexOf(token)+']' : literal(token)+'n'
    return op ? 'BigInt.asIntN(64,'+ref(left)+op+ref(right)+')' : ref(left)
  }
  let result = operand(left)
  if (op) {
    const b = operand(right)
    code += ({'+':'a','-':'s','*':'m'})[op]+result+','+b+';'
    result = next++
  }
  code += 'R'+result
  const dir = mkdtempSync(tmpdir()+'/airweb-')
  try {
    const src = dir+'/action.air', out = dir+'/action.wasm'
    writeFileSync(src,code)
    execFileSync('air',['check',src])
    execFileSync('air_wasm',[src,'-o',out,'--name','run'])
    const bytes = readFileSync(out)
    if (!WebAssembly.validate(bytes)) throw Error('invalid Wasm output')
    return bytes.toString('base64')
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

// Factor identical groups of independent controls into one initialization loop.
function repeated(states, handlers, clicks, bindings, selector) {
  const n = states.size
  if (n < 2 || clicks.length % n || bindings.length !== n ||
      !bindings.every((t,i)=>t===i) || new Set(states.values()).size !== 1) return ''
  const width = clicks.length/n
  const expressions = []
  for (const [i,a] of clicks.entries()) {
    const [t,value] = handlers[a]
    if (t !== Math.floor(i/width)) return ''
    const local = value.replaceAll('s['+t+']','x')
    if (local.includes('s[')) return ''
    if (i < width) expressions.push(local)
    else if (local !== expressions[i%width]) return ''
  }
  const body = expressions.map(expr=>'b[j++].onclick=()=>d.textContent=x='+expr).join(';')
  return 'let q=x=>document.querySelectorAll(x),b=q("'+selector+'"),j=0;for(let d of q("output")){let x='+states.values().next().value+'n;'+body+'}'
}

function runtime(states, handlers, clicks, bindings, wasm, allButtons, outputs, batch) {
  if (!clicks.length) return ''
  const vars = bindings.map((_,j)=>'d'+j)
  let code = 'let s=['+[...states.values()].map(v=>v+'n').join(',')+'],q=x=>document.querySelectorAll(x),b=q("'+(allButtons?'button':'[data-click]')+'");'
  if(batch||vars.length>32){
    const selector=outputs?'output':'[data-bind]'
    const groups=Array.from({length:states.size},()=>[])
    bindings.forEach((t,i)=>groups[t].push(i))
    code+='let nodes=[...q("'+selector+'")],groups=['+groups.map(g=>g.length===bindings.length?'nodes':'['+g.map(i=>'nodes['+i+']').join(',')+']').join(',')+'];'
    code+='function paint(i){let v=String(s[i]);for(let n of groups[i])n.textContent=v}'
    if(batch)code+='let dirty=new Set;function update(i){if(!dirty.size)queueMicrotask(()=>{dirty.forEach(paint);dirty.clear()});dirty.add(i)}'
    const active=new Map()
    clicks.forEach((a,i)=>{
      const [t,v]=handlers[a]
      const key=t+':'+v
      if(!active.has(key)){
        const id=active.size
        active.set(key,id)
        if(wasm)code+='let f'+id+'=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob("'+v+'"),c=>c.charCodeAt(0)))).exports.run;'
        code+='function h'+id+'(){s['+t+']='+(wasm?'f'+id+'(...s)':v)+';'+(batch?'update':'paint')+'('+t+')}'
      }
      code+='b['+i+'].onclick=h'+active.get(key)+';'
    })
    return '<script>{'+code+'}</script>'
  }
  if (vars.length) code += 'let ['+vars+']=q("'+(outputs?'output':'[data-bind]')+'");'
  const used = new Set()
  clicks.forEach((action,i) => {
    if (used.has(action)) return
    used.add(action)
    const [target,value] = handlers[action]
    let expr = value
    if (wasm) {
      code += 'let f'+action+'=new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob("'+value+'"),c=>c.charCodeAt(0)))).exports.run;'
      expr = 'f'+action+'(...s)'
    }
    clicks.forEach((a,j)=>{if(a===action) code+='b['+j+'].onclick='})
    code += '()=>'
    bindings.forEach((t,j)=>{if(t===target) code+='d'+j+'.textContent='})
    code += 's['+target+']='+expr+';'
  })
  if (!wasm) {
    const declarations = [...states.values()].map((v,i)=>'s'+i+'='+v+'n')
    code = code.replace(/^let s=\[[0-9n,]+\],/,'let '+declarations.join(',')+',')
      .replace(/s\[(\d+)\]/g,'s$1')
  }
  if (!wasm && outputs) {
    const loop = repeated(states,handlers,clicks,bindings,allButtons?'button':'[data-click]')
    if (loop && loop.length < code.length) code = loop
  }
  return '<script>{'+code+'}</script>'
}

export function compile(source, {wasm=false,compactLoops=false,batch=false}={}) {
  if(/^document\r?\n/.test(source))return compileDocument(source)
  let scenes=[],loops=[],taps=[]
  if(!/^view\s*$/m.test(source)) ({source,scenes,loops,taps}=expand(source,compactLoops))
  let buttonCount = 0, outputCount = 0
  const clicks = [], bindings = []
  const states = new Map(), actions = new Map(), handlers = [], stack = []
  let title = 'Air Web', html = '', css = '', section = '', line = 0
  const close = depth => {
    while (stack.length > depth) {const tag=stack.pop(); if(tag)html += '</'+tag+'>'}
  }
  try {
    for (const raw of source.split(/\r?\n/)) {
      line++
      const s = raw.trim()
      if (!s || s.startsWith('//')) continue
      let m
      if (!section && (m = /^title (.+)$/.exec(s))) title = m[1]
      else if (!section && (m = /^state (\w+): i64 = (.+)$/.exec(s))) {
        if (actions.size || states.has(m[1]) || !/^[a-zA-Z_]/.test(m[1]))
          throw Error('declare unique state names before actions')
        states.set(m[1],literal(m[2]))
      } else if (!section && (m = /^on (\w+): (\w+) = (.+)$/.exec(s))) {
        if (actions.has(m[1])) throw Error('duplicate action')
        if (!states.has(m[2])) throw Error('unknown target '+m[2])
        const names = [...states.keys()]
        actions.set(m[1],handlers.length)
        handlers.push([names.indexOf(m[2]),{names,expression:m[3],js:kernel(names,m[3],false)}])
      } else if (!section && s === 'view') section = 'view'
      else if (section === 'view' && s === 'style') section = 'style'
      else if (section === 'style') {
        if (s.includes('<')) throw Error('unexpected < in style')
        if (s.startsWith('@') || !s.includes(' | ')) css += s+'\n'
        else {
          const [selector,...rules] = s.split(' | ')
          css += selector+'{'+rules.map(rule => {
            const pair = /^([\w-]+) (.+)$/.exec(rule)
            if (!pair) throw Error('expected property value')
            return pair[1]+':'+pair[2]
          }).join(';')+'}'
        }
      } else if (section === 'view') {
        const depth = (raw.length-raw.trimStart().length)/2
        if (raw.includes('\t') || !Number.isInteger(depth) || depth > stack.length)
          throw Error('indent children by two spaces')
        close(depth)
        if(depth && !stack[depth-1])throw Error("input cannot contain children")
        m = /^(input|canvas|article|form|label|table|thead|tbody|tr|th|td|ul|li|nav|main|section|header|footer|div|span|h[1-6]|p|button|strong|output|small)([.\w-]*)(?: @(\w+))?(?: (.*))?$/.exec(s)
        if (!m || (m[2] && !/^([.][\w-]+)+$/.test(m[2]))) throw Error('invalid view element')
        const [,tag,classes,action,content=''] = m
        if(tag==='input'){
          if(classes||action||! /^(email|text|number|search) [a-zA-Z_]\w*( required)?$/.test(content))throw Error('expected input type name [required]')
          const [type,name,required]=content.split(' ')
          html+='<input type="'+type+'" name="'+name+'"'+(required?' required':'')+'>'
          stack.push('')
          continue
        }
        if(tag==='canvas'&&!scenes.length) throw Error('use a scene declaration')
        if (action && (!actions.has(action) || tag !== 'button')) throw Error('expected a known action on a button')
        if (tag === 'button') buttonCount++
        if (tag === 'output') outputCount++
        if (action) clicks.push(actions.get(action))
        html += '<'+tag+(classes?' class="'+classes.slice(1).replaceAll('.',' ')+'"':'')+
          (action?' data-click':'')+'>'
        html += escapeHTML(content).replace(/\{(\w+)\}/g, (_,name) => {
          if (!states.has(name)) throw Error('unknown binding '+name)
          bindings.push([...states.keys()].indexOf(name))
          return '<span data-bind>'+states.get(name)+'</span>'
        })
        stack.push(tag)
      } else throw Error('expected title, state, on or view')
    }
    if (!html) throw Error('missing view')
    close(0)
    const active=new Set(clicks)
    handlers.forEach(([target,h],i)=>{
      handlers[i]=[target,wasm&&active.has(i)?kernel(h.names,h.expression,true):h.js]
    })
    // Omit markers when tag order alone identifies all controls and bindings.
    const allButtons = buttonCount === clicks.length && !css.includes('data-click')
    if (allButtons) html = html.replace(/(<button(?: class="[^"]*")?) data-click>/g,'$1>')
    const sole = /(<output(?: class="[^"]*")?>)<span data-bind>([0-9]+)<\/span><\/output>/g
    const outputs = !/span|data-bind|[*]|:has|:empty|:first|:last|:only|:nth/i.test(css) &&
      bindings.length === outputCount && [...html.matchAll(sole)].length === outputCount
    if (outputs) html = html.replace(sole,'$1$2</output>')
    html = html.replace(/ class="([\w-]+)"/g," class=$1")
    if(taps.length)html+='<script>for(const ms of '+JSON.stringify(taps)+')for(const el of document.querySelectorAll("button.awTap"+ms))el.addEventListener("click",()=>{if(!matchMedia("(prefers-reduced-motion:reduce)").matches)el.animate({scale:[1,.94,1]},ms)})</script>'
    if(loops.length)html+='<script>for(let [id,n] of '+JSON.stringify(loops)+'){let e=document.querySelector("."+id);e.classList.remove(id);if(!e.className)e.removeAttribute("class");let t=e.outerHTML;e.outerHTML=Array.from({length:n},(_,i)=>t.replaceAll("awRowIndex",i+1)).join("")}</script>'
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(title)}</title><style>${css}</style><body>${html}${runtime(states,handlers,clicks,bindings,wasm,allButtons,outputs,batch)}${renderScenes(scenes)}</body></html>`
  } catch (e) { throw Error('line '+line+' — '+e.message) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, ,src,out] = process.argv
  if (!src || !out || resolve(src) === resolve(out)) {
    console.error('Usage: node airweb.mjs input.airweb output.html [--wasm]')
    process.exitCode = 1
  } else {
    try { writeFileSync(out,compile(readFileSync(src,'utf8'),{wasm:process.argv[4]==='--wasm'})) }
    catch (e) { console.error(src+' '+e.message); process.exitCode = 1 }
  }
}
