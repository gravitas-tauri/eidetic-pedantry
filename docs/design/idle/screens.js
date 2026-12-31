// Plain browser script. Edit the sample data or any screen below and refresh.
const $ = selector => document.querySelector(selector)
const escapeText = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const decks = [
  {name:'French travel',target:'French',base:'English',description:'Vocabulary for getting around Paris. From the course book French for Travellers, units 1–4.'},
  {name:'Everyday French',target:'French',base:'English',description:'Words I want to use in everyday conversations with neighbours and friends.'},
  ...extraDecks.map(([name,target,description]) => ({name,target,description,base:'English'}))
]
function pair(i) {
  return decks[i].target + ' → ' + decks[i].base
}
const notes = [
  {target:'tour', meaning:'tower', tags:'Paris, Places', context:'La tour est haute.', source:'Walking tour near the Eiffel Tower', missing:true},
  {target:'gare', meaning:'station', hint:'feminine', link:'la gare', tags:'Travel'},
  {target:'train', meaning:'train', hint:'feminine', tags:'Travel'},
  {deck:1, target:'pont', meaning:'bridge', link:'le pont', removed:true, tags:'Places'},
  ...examples
]
notes.forEach(n => {
  n.deck ??= 0
  if (n.hint) n.importTarget = n.target
})
function deckField(value) {
  return `<label>Deck<select name="deck">${decks.map(({name},i) => `<option value="${i}" ${value === i ? 'selected' : ''}>${escapeText(name)}</option>`).join('')}</select></label>`
}
const pages = {library:'Library', edit:'Edit note', add:'Add note', links:'Review grammar', decks:'Decks', deck:decks[0].name, everyday:decks[1].name, import:'Import notes', study:'Study', review:'Select a deck', filters:'Saved filters', objectives:'New learning objective', session:'Session', complete:'Session complete', settings:'Settings'}
const deckPages = decks.map((d,i)=>['deck','everyday'][i] || 'deck-'+i)
deckPages.forEach((id,i)=>pages[id]=decks[i].name)
const area = {study:'study', review:'study', filters:'study', objectives:'study', complete:'study', settings:'settings'}
const parentPage = {deck:'decks', everyday:'decks', review:'study', filters:'study', objectives:'study'}
let page, selected = 0, draft, queue = [], index = 0, revealed = false, importedDeck = null

const picker = $('#screen')
function updatePicker() {
  picker.replaceChildren(...Object.entries(pages).map(([id,title]) => new Option(title,id)))
}
updatePicker()
picker.onchange = () => go(picker.value)
$('#size').onchange = e => $('#device').style.width = e.target.value + 'px'
$('#theme').onclick = () => {
  const root = document.documentElement
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
}
function go(id) {
  if (location.hash === '#' + id) render()
  else location.hash = id
}
function rowContent(title,caption,indicator) {
  return `<span>${escapeText(title)}${caption ? '<small>'+escapeText(caption)+'</small>' : ''}</span>
    <span class="indicator" aria-hidden="true">${indicator}</span>`
}
function row(id,title,caption,action = '') {
  return `<a class="row" href="#${id}" onclick="${action}">${rowContent(title,caption,'›')}</a>`
}
function actionRow(title,caption,action,kind,disabled = false) {
  const cue = {start:'▶︎',link:'Choose',dialog:'…',danger:'…'}[kind]
  const label = {start:'Start session',link:'Choose word'}[kind]
  const name = label ? `aria-label="${escapeText(label+' · '+title+' · '+caption)}"` : 'aria-haspopup="dialog"'
  return `<button type="button" class="row ${kind}" ${name} onclick="${action}" ${disabled ? 'disabled' : ''}>
    ${rowContent(title,caption,cue)}</button>`
}
function button(title, action, primary = false) {
  return `<button type="button" class="${primary ? 'primary' : ''}" onclick="${action}">${title}</button>`
}
function field(name, title, value = '') {
  return `<label>${title}<input name="${name}" value="${escapeText(value)}"></label>`
}
function modal(content) {
  const dialog = $('dialog')
  dialog.innerHTML = `<div class="stack">${content}${button('Cancel', "document.querySelector('dialog').close()")}</div>`
  dialog.querySelector('h2').id = 'dialog-title'
  dialog.setAttribute('aria-labelledby','dialog-title')
  dialog.showModal()
}
function candidates(note) {
  const key = withoutArticle(formKey(note.target))
  return [...vocabulary.keys()].filter(word => vocabulary.get(word).language === decks[note.deck].target &&
    [word,vocabulary.get(word).plural].some(form => form && withoutArticle(formKey(form)) === key))
}
function grammarLine(word, ...features) {
  return `<span class="grammar-line"><b>${escapeText(word)}</b> · ${features.map(escapeText).join(' · ')}</span>`
}
function wordLine(word) {
  return grammarLine(word,...vocabulary.get(word).details)
}
function importedHint(n) {
  return n.hint ? `<div><small>Imported hint</small>${grammarLine(n.importTarget,n.hint)}</div>` : ''
}
function lookup(note) {
  const matches = candidates(note).filter(word => {
    const item = vocabulary.get(word)
    const numberHint = ['singular','plural'].includes(note.hint)
    if (note.hint && !numberHint && !item.details.includes(note.hint)) return false
    if (item.group === 'Nouns') return Boolean(nounExpression(note,word))
    return !numberHint && formKey(note.target) === formKey(word)
  })
  note.link = matches.length === 1 ? matches[0] : ''
  note.removed = note.unlinked = false
}
function status(note) {
  if (note.removed) return 'Removed from dictionary · ' + note.link
  if (note.link) return entry(note).details.join(' · ')
  if (note.unlinked) return 'No word chosen'
  if (!candidates(note).length) return 'No match'
  return candidates(note).length > 1 && !note.hint ? 'Two matches' : 'Hint conflict'
}
function pending(note) {
  return note.removed || (!note.link && !note.unlinked && candidates(note).length)
}
function noteRows(deck) {
  return notes.map((n,i) => {
    if (deck !== undefined && deck !== n.deck) return ''
    const description = (deck === undefined ? decks[n.deck].name + ' · ' : '') + status(n)
    return row('edit',studyTarget(n)+' · '+n.meaning,description,'selected='+i)
  }).join('')
}

let origin = 'library'
function initialDeck() {
  return Math.max(0,deckPages.indexOf(origin))
}
function addOptions() {
  const context = page === 'library' ? '' : '?from=' + page
  modal(`<h2>Add notes</h2>
    ${context ? '<p>Deck · '+escapeText(pages[page])+'</p>' : ''}
    <div class="rows">
      ${row('add'+context,'Add a note','Enter a word or phrase manually.')}
      ${row('import'+context,'Import notes','Add multiple notes from a file.')}
    </div>`)
}
function library() {
  const count = notes.filter(pending).length
  return `<div class="rows">${row('decks','Decks',decks.filter(Boolean).length + ' decks')}${row('links','Review grammar',count + ' to resolve')}</div>
    <h2>All notes · ${notes.length}</h2><div class="rows">${noteRows()}</div>`
}
function grammar(n,i) {
  const options = candidates(n)
  const hint = importedHint(n)
  const unlink = button('Clear choice','pick('+i+',-1)')
  if (n.removed) return hint + `<p class="warn">No longer in the dictionary. Your saved word is still available.</p>${wordLine(n.link)}${unlink}`
  if (n.link) return hint + `<div><small>Dictionary entry</small>${wordLine(n.link)}</div>
    <div class="line">${options.length > 1 ? button('Change','showChoices()') : ''}${unlink}</div>`
  if (!n.target.trim()) return '<p>Enter target text to find a matching word.</p>'
  if (!options.length) return hint + '<p>No matching word. You can still save this note.</p>'
  const warning = status(n) === 'Hint conflict' ? '<p class="warn">The imported hint conflicts with the match. You can still choose it.</p>' : ''
  return hint + warning + choices(n,i)
}
function choices(n,i) {
  return '<p>Choose the word you mean.</p>' +
    '<div class="rows">' + candidates(n).map((w,j) =>
      actionRow(w,vocabulary.get(w).details.join(' · '),'pick('+i+','+j+')','link')).join('') + '</div>'
}
function showChoices() {
  const match = $('#match')
  delete match.dataset.content
  match.innerHTML = importedHint(draft) + choices(draft) + button('Keep current word','updateEditor()')
  match.querySelector('button').focus()
}
function links() {
  return '<p>Check these words before practising their grammar.</p>' +
    (notes.map((n,i) => pending(n) ? `<div class="panel stack"><strong>${escapeText(studyTarget(n))} · ${escapeText(n.meaning)}</strong>${grammar(n,i)}</div>` : '').join('') || '<h2>All caught up</h2>')
}
function pick(i,j) {
  const n = i === undefined ? draft : notes[i]
  n.link = candidates(n)[j] || ''
  n.unlinked = j < 0
  n.removed = false
  if (i === undefined) {
    updateEditor()
    $('#match button')?.focus()
  }
  else render()
}
function closeIcon(label,action) {
  return `<button class="editor-icon" aria-label="${label}" title="${label}" onclick="${action}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
    </button>`
}
function editorHeader() {
  return `${closeIcon('Cancel','leaveEditor()')}
    <h1 tabindex="-1">${pages[page]}</h1>
    <button class="editor-icon primary" aria-label="Save" title="Save" id="save" form="note" disabled>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg>
    </button>`
}
function editor() {
  draft = page === 'edit' ? {...notes[selected]} : {target:'',meaning:'',deck:initialDeck()}
  return `<form id="note"><div class="line deck-context">
    ${page === 'edit' ? `<div><small>Deck</small><strong>${escapeText(decks[draft.deck].name)}</strong></div>` : deckField(draft.deck)}
    <p id="pair">${pair(draft.deck)}</p></div>
    <div class="columns stack"><div class="stack">
    ${field('target','Target text',draft.target)}${field('meaning','Meaning',draft.meaning)}
    <section class="panel stack"><h2>Grammar</h2><div id="match" class="stack" aria-live="polite"></div></section></div>
    <div class="stack">${tagField('Tags')}
    ${field('context','Context',draft.context)}${field('source','Source',draft.source)}</div></div></form>`
}
function updateEditor() {
  const original = notes[selected]
  const dirty = page === 'add' || $('#tag-entry').value.trim() || Object.keys(draft).some(k => (draft[k] || '') !== (original[k] || ''))
  $('#save').disabled = !dirty || !draft.target.trim() || !draft.meaning.trim()
  const content = grammar(draft)
  const match = $('#match')
  if (match.dataset.content !== content) {
    match.innerHTML = content
    match.dataset.content = content
  }
}
function tagField(label) {
  return `<div class="tags">
      <label for="tag-entry">${label}</label>
      <div class="tag-box"><div id="pills"></div>
        <input id="tag-entry" placeholder="Add tag" autocomplete="off" aria-describedby="tag-help">
      </div>
      <small id="tag-help">Press Enter or comma to finish a tag.</small>
    </div>`
}
function bindTags(model,changed = () => {}) {
  const input = $('#tag-entry')
  const box = $('.tag-box')
  const pills = $('#pills')
  const split = text => text.split(/[,\r\n]/).map(t => t.trim()).filter(Boolean)
  const tags = new Set(split(model.tags || ''))
  function draw() {
    pills.replaceChildren()
    for (const tag of tags) {
      const pill = document.createElement('button')
      pill.type = 'button'
      pill.className = 'pill'
      pill.textContent = tag + ' ×'
      pill.setAttribute('aria-label', 'Remove tag ' + tag)
      pill.onclick = () => {
        tags.delete(tag)
        input.focus()
        commit()
      }
      pills.append(pill)
    }
  }
  function commit(text = input.value) {
    for (const tag of split(text)) tags.add(tag)
    input.value = ''
    model.tags = [...tags].join(', ')
    draw()
    changed()
  }
  input.onkeydown = e => {
    if (!e.isComposing && (e.key === 'Enter' || e.key === ',')) {
      e.preventDefault()
      commit()
    }
  }
  input.onpaste = e => {
    const text = e.clipboardData.getData('text')
    if (/[,\r\n]/.test(text)) {
      e.preventDefault()
      commit(input.value.slice(0,input.selectionStart) + text + input.value.slice(input.selectionEnd))
    }
  }
  input.oninput = e => {
    if (!e.isComposing && input.value.includes(',')) commit()
    else changed()
  }
  box.onclick = e => { if (e.target === box) input.focus() }
  box.onfocusout = e => {
    if (input.value && !box.contains(e.relatedTarget)) commit()
  }
  draw()
  return commit
}
function bindEditor() {
  const commitTags = bindTags(draft,updateEditor)
  updateEditor()
  const form = $('#note')
  form.oninput = e => {
    if (!e.target.name) return
    draft[e.target.name] = e.target.name === 'deck' ? Number(e.target.value) : e.target.value
    if (e.target.name === 'deck') $('#pair').textContent = pair(draft.deck)
    if (['target','deck'].includes(e.target.name)) lookup(draft)
    updateEditor()
  }
  form.onsubmit = e => {
    e.preventDefault()
    commitTags()
    if (page === 'add') notes.push(draft)
    else notes[selected] = draft
    leaveEditor(true)
  }
}
const samples = {
  French:['rue','tour'], English:['street','turn'], German:['Straße','Reihe'],
  Italian:['strada','turno'], Spanish:['calle','turno']
}
function sampleNotes(deck) {
  const {target,base} = decks[deck]
  return samples[target].map((text,i) => {
    const n = {target:text,meaning:samples[base][i],deck}
    if (text === 'tour') Object.assign(n,{hint:'masculine',importTarget:text})
    lookup(n)
    return n
  })
}
function importPreview(deck) {
  return `<p>${pair(deck)} · 2 new notes</p><h2>Preview</h2>` +
    sampleNotes(deck).map(n => `<div>${studyTarget(n)} · ${n.meaning}
      ${n.hint ? '<small>Imported hint · '+n.hint+'</small>' : ''}
      ${n.link ? '<small>Dictionary entry · '+wordLine(n.link)+'</small>' : ''}</div>`).join('')
}
function importNotes() {
  if (importedDeck !== null) return `<h2>Added 2 notes to ${escapeText(decks[importedDeck].name)}</h2>` +
    row(origin === 'library' ? 'library' : deckPages[importedDeck],'View notes')
  return `<p>Sample file · vocabulary.csv</p><div class="panel stack">${deckField(initialDeck())}
    ${tagField('Tags for all notes')}</div>
    <div id="preview" class="stack">${importPreview(initialDeck())}</div>
    <button class="primary" id="import-notes">Import 2 notes</button>`
}
function commitImport(tags) {
  importedDeck = Number($('[name=deck]').value)
  for (const n of sampleNotes(importedDeck)) notes.push({...n,tags})
  render()
}
const directions = ['Recognition','Production']
function deckPlan(i) {
  return {get name() { return decks[i].name },decks:[i],tags:[],types:directions}
}
const deckPlans = decks.map((_,i) => deckPlan(i))
const saved = [
  {name:'French gender practice',decks:[1],tags:['Double meanings'],types:['Gender']},
  {name:'German at home · noun practice', decks:[5],tags:[],types:[...directions,'Gender','Plural']},
  {name:'Travel vocabulary', decks:[0],tags:['Travel'],types:directions},
  {name:'French nouns', decks:[0,1,2,3],tags:[],types:['Gender','Plural']}
]
let lastPlan = deckPlans[0]
const tagsOf = n => (n.tags || '').split(',').map(t => t.trim()).filter(Boolean)
const hiddenCards = new Map()
let editingCard = false
let grades = []
let skippedGrammar = 0
function study() {
  const count = preview(lastPlan).cards.length
  return `<h2>Quick start</h2>
    <div class="hero stack"><div>${escapeText(lastPlan.name)}<b>${count} cards</b>${escapeText(lastPlan.types.join(' · '))}</div>
    <button onclick="start(lastPlan)" ${count ? '' : 'disabled'}>Repeat previous</button></div>
    <div class="rows">${row('review','Select a deck','Recognition and production')}
    ${row('filters','Select a saved filter',saved.length+' saved filters')}
    ${row('objectives','New learning objective','Choose decks, tags and what to practise')}</div>`
}
function quickList(plans,key) {
  return '<p>Choose one to start immediately.</p><div class="rows">' + plans.map((plan,i) => {
    const count = preview(plan).cards.length
    const details = key === 'saved' ? describe(plan) : plan.types.join(' · ')
    const caption = count + (count === 1 ? ' card' : ' cards') + ' · ' + details
    return actionRow(plan.name,caption,`start(${key}[${i}])`,'start',!count)
  }).join('') + '</div>'
}
function start(plan,remember = false) {
  const {cards,missing} = preview(plan)
  if (!cards.length) return
  if (remember) {
    plan = equivalent(plan) || plan
    if (!saved.includes(plan)) saved.push(plan)
  }
  lastPlan = plan
  missing.forEach(n => n.missing = false)
  queue = cards
  grades = []
  skippedGrammar = 0
  index = 0
  revealed = false
  go('session')
}
const gradeNames = ['Again','Hard','Good','Easy']
function session() {
  const filter = equivalent(lastPlan)
  const needsReview = pending(notes[queue[index].noteId])
  return `<progress aria-label="Session progress" value="${index}" max="${queue.length}"></progress>
    <div class="card-area">
      <button type="button" class="panel card" onclick="revealed=!revealed; render()">
        ${cardContent(queue[index],revealed)}
        <small>${revealed ? 'Tap to see the prompt again' : 'Tap to reveal the answer'}</small>
      </button>
      ${needsReview ? `<button type="button" class="grammar-review" onclick="editCard()" ${revealed ? '' : 'inert'}>Grammar needs review</button>` : ''}
    </div>
    <div class="grades" role="group" aria-label="Grade your recall" ${revealed ? '' : 'inert'}>
      ${gradeNames.map(label => `<button data-grade="${label}" onclick="grade(this.dataset.grade)">${label}</button>`).join('')}
    </div>
    <footer class="session-tools">
      ${skippedGrammar ? '<small class="skip-notice" role="status">'+skipMessage()+'</small>' : ''}
      ${button('Edit note','editCard()')}
      ${button('Bury for today','skipCard(false)')}
      ${button('Suspend','skipCard(true)')}
      ${filter ? '<small>'+escapeText(filter.name)+'</small>' : button('Save filter','saveFilter()')}
    </footer>`
}
function editCard() {
  selected = queue[index].noteId
  editingCard = true
  render()
}
function leaveEditor(committed = false) {
  if (!editingCard) return go(page === 'add' ? origin : 'library')
  editingCard = false
  if (committed) {
    // Preserve the original order and all note cards. Never substitute a different word's drills.
    const current = queue[index]
    const before = queue.length
    queue = queue.filter((card,i) => i < index || card.noteId !== selected ||
      directions.includes(card.type) || card.word === notes[selected].link)
    const skipped = before - queue.length
    skippedGrammar += skipped
    if (current !== queue[index]) revealed = false
    if (!queue[index]) return go('complete')
  }
  render()
}
function saveFilter() {
  saved.push(lastPlan)
  render()
}
function skipCard(suspend) {
  const midnight = new Date().setHours(24,0,0,0)
  hiddenCards.set(queue[index].key,suspend ? Infinity : midnight)
  advance()
}
function grade(label) {
  if (!revealed) return
  grades.push(label)
  advance()
}
function advance() {
  revealed = false
  index++
  if (index === queue.length) go('complete')
  else render()
}
function skipMessage() {
  return countOf(skippedGrammar,'grammar question')+' skipped after editing.'
}
function summary() {
  return `<div class="hero">${escapeText(lastPlan.name)}<b>${grades.length} of ${queue.length + skippedGrammar} reviewed</b></div>
    ${skippedGrammar ? '<p>'+skipMessage()+'</p>' : ''}
    <div class="grades">${gradeNames.map(label => `<span data-grade="${label}">${label}<br>${grades.filter(g=>g===label).length}</span>`).join('')}</div>
    ${button('Done',"go('study')",true)}`
}
function settings() {
  return `<h2>Appearance</h2>${button('Switch theme',"document.getElementById('theme').click()")}
    <h2>Local data</h2><div class="rows">
    ${actionRow('Back up data','Save a copy of your notes, history and settings.',"showDataDialog('Back up data')",'dialog')}
    ${actionRow('Restore backup','Merge a backup with your existing data.',"showDataDialog('Restore backup')",'dialog')}
    ${actionRow('Purge local data','Permanently delete all study data and settings on this device.',"showDataDialog('Purge local data')",'danger')}
    </div>
    <div class="line"><h2>Lexicons</h2><button onclick="checkLexicons(this)">Check now</button></div>
    <div class="panel stack" role="status">
      ${[['French','2026-12-18T09:30:00Z','2026-12-01'],['German','2026-12-21T14:15:00Z','2026-12-15']].map(([language,version,source]) =>
        `<div class="lexicon"><h3>${language}</h3><p class="update">Up to date.</p>
        <small>Version ${version}</small><small>Source date ${source} · Wiktionary contributors · CC BY-SA 4.0</small></div>`).join('')}
    </div>
    <h2>About</h2><p>IDLE · Design preview<br>Build 2026-12-28 · Sample lexicon data</p>`
}
function showDataDialog(title) {
  const warning = title === 'Purge local data' ? '<p>This would permanently delete notes, cards, review history and settings on this device.</p>' : ''
  modal(`<h2>${title}</h2>${warning}<p>Preview only. No device data will change.</p>`)
}
function checkLexicons(control) {
  const messages = control.closest('main').querySelectorAll('.update')
  control.disabled = true
  messages.forEach(message => message.textContent = 'Checking…')
  setTimeout(() => {
    messages.forEach(message => message.textContent = 'Up to date. Checked just now.')
    control.disabled = false
  }, 650)
}
const views = {
  review: () => quickList(deckPlans,"deckPlans"), filters: () => quickList(saved,"saved"),
  library, edit:editor, add:editor, links, study, objectives, session, settings, import:importNotes,
  decks: () => '<div class="rows">' + decks.map(({name},i) => {
    const count = notes.filter(n => n.deck === i).length
    return row(deckPages[i],name,count + (count === 1 ? ' note' : ' notes') + ' · ' + pair(i))
  }).join('') + '</div>',
  ...Object.fromEntries(deckPages.map((id,i)=>[id,()=>deckView(i)])),
  complete: summary
}
function deckView(i) {
  const count = notes.filter(n => n.deck === i).length
  const description = decks[i].description
  return `<div class="deck-info"><small>${pair(i)}</small>
    ${description ? '<p>'+escapeText(description)+'</p>' : ''}</div>
    <div class="rows">
      ${actionRow('Rename deck',description ? 'Edit name or description' : 'Edit name or add a description','deckDialog('+i+')','dialog')}
      ${actionRow('Delete deck',count ? 'Only empty decks can be deleted.' : 'Remove this empty deck.','confirmDelete('+i+')','danger',count > 0)}
    </div>
    <h2>Notes · ${count}</h2>
    ${count ? '<div class="rows">'+noteRows(i)+'</div>' : '<p>Use + Add notes to enter a word or import a file.</p>'}`

}
function render() {
  $('dialog').close()
  const [route,query] = location.hash.slice(1).split('?')
  const id = route || new URLSearchParams(location.search).get('screen')
  const from = new URLSearchParams(query).get('from')
  origin = deckPages.includes(from) ? from : 'library'
  if (id !== 'import') importedDeck = null
  page = Object.hasOwn(views,id) ? id : 'library'
  if (page !== 'session') editingCard = false
  if (editingCard) page = 'edit'
  picker.value = page
  const editing = page === 'edit' || page === 'add'
  const running = page === 'session'
  if (running && !queue[index]) {
    queue = preview(lastPlan).cards
    if (!queue.length) return go('study')
    grades = []
    skippedGrammar = 0
    revealed = false
    index = 0
  }
  const back = page === 'import' ? origin : deckPages.includes(page) ? 'decks' : parentPage[page] || 'library'
  const root = ['study','library','settings','complete','session'].includes(page)
  $('header').innerHTML = editing ? editorHeader() : (root ? '' : `<a href="#${back}" aria-label="Back to ${pages[back]}">‹ Back</a>`) +
    `<h1 tabindex="-1">${running ? 'Card '+(index+1)+' of '+queue.length : escapeText(pages[page])}</h1>` +
    headerAction(running)
  const main = $('main')
  main.classList.toggle('reviewing',running)
  main.innerHTML = views[page]()
  if (editing) bindEditor()
  if (page === 'import' && importedDeck === null) {
    const shared = {tags:'Paris'}
    const commitTags = bindTags(shared)
    $('#import-notes').onclick = () => {
      commitTags()
      commitImport(shared.tags)
    }
    $('[name=deck]').onchange = e => $('#preview').innerHTML = importPreview(Number(e.target.value))
  }
  if (page === 'objectives') refreshPlan()
  main.scrollTop = 0
  $('nav').innerHTML = running || editing ? '' : ['study','library','settings'].map(id =>
    `<a href="#${id}" ${(area[page] || 'library') === id ? 'aria-current="page"' : ''}>${pages[id]}</a>`).join('')
  $(running ? '.card' : 'h1').focus({preventScroll:true})
}
window.onhashchange = render
render()

function headerAction(running) {
  if (running) return closeIcon('End session',"go(grades.length ? 'complete' : 'study')")
  if (page === 'decks') return '<button class="primary" aria-haspopup="dialog" onclick="deckDialog()">＋ New deck</button>'
  if (page === 'library' || deckPages.includes(page)) {
    return '<button class="primary" aria-haspopup="dialog" onclick="addOptions()">＋ Add notes</button>'
  }
  return ''
}

function languageField(key,label) {
  return `<label>${label}<select name="${key}" required><option value="">Choose language</option>
    ${Object.keys(samples).sort().map(lang=>'<option>'+lang+'</option>').join('')}</select></label>`
}

function deckDialog(i) {
  const deck = decks[i]
  modal(`<h2>${deck ? 'Rename deck' : 'New deck'}</h2>
    <form id="deck-form">
      ${field('deckName','Name',deck?.name)}
      <label>Description (optional)
        <textarea name="description" rows="3" placeholder="What are you learning? Where do the notes come from?">${escapeText(deck?.description)}</textarea>
      </label>
      ${deck ? '<p>'+pair(i)+'</p>' : languageField('target','Target language')+languageField('base','Base language')}
      <button class="primary">${deck ? 'Save' : 'Create deck'}</button>
    </form>`)
  const form = $('#deck-form')
  const nameInput = form.elements.deckName
  function validate() {
    const name = nameInput.value.trim().toLowerCase()
    const taken = name === 'default' || decks.some((d,id)=>id !== i && d.name.toLowerCase() === name)
    nameInput.setCustomValidity(!name ? 'Enter a deck name.' : taken ? 'Choose a different deck name.' : '')
    if (deck) {
      form.querySelector('button').disabled = nameInput.value.trim() === deck.name &&
        form.elements.description.value.trim() === deck.description
    } else {
      const {target,base} = form.elements
      base.setCustomValidity(base.value && base.value === target.value ? 'Choose two different languages.' : '')
    }
  }
  form.oninput = validate
  validate()
  form.onsubmit = event => {
    event.preventDefault()
    const name = nameInput.value.trim()
    const description = form.elements.description.value.trim()
    if (deck) {
      Object.assign(deck,{name,description})
    } else {
      i = decks.length
      decks.push({name,description,target:form.elements.target.value,base:form.elements.base.value})
      deckPages[i] = 'deck-'+i
      deckPlans[i] = deckPlan(i)
      views[deckPages[i]] = () => deckView(i)
      parentPage[deckPages[i]] = 'decks'
    }
    pages[deckPages[i]] = name
    updatePicker()
    go(deckPages[i])
  }
}

function confirmDelete(i) {
  modal(`<h2>Delete deck?</h2><p>Delete the empty deck “${escapeText(decks[i].name)}”?</p>
    <button class="delete-confirm">Delete deck</button>`)
  $('dialog .delete-confirm').onclick = () => {
    if (notes.some(n => n.deck === i)) return
    const id = deckPages[i]
    // Keep indexes stable for notes and saved filters belonging to other decks.
    delete pages[id]
    delete views[id]
    delete parentPage[id]
    delete decks[i]
    delete deckPlans[i]
    delete deckPages[i]
    updatePicker()
    go('decks')
  }
  $('dialog button:last-child').focus()
}
