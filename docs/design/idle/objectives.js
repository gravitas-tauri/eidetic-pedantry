// The same selection feeds the live counts, preview, saved filters and session.
const groups = {Nouns:['Gender','Plural','Declension'],Verbs:['Conjugation'],Adjectives:['Agreement']}
const refine = {Declension:['cases'],Conjugation:['tenses'],Agreement:['adjectiveCases','strengths']}
const refinementNames = {cases:'Noun cases',tenses:'Tenses',adjectiveCases:'Adjective cases',strengths:'Strength'}
const criteria = ['decks','tags','classes','types',...Object.keys(refinementNames)]
const entry = note => vocabulary.get(note.link)
const matchesAny = (values,value) => !values?.length || values.includes(value)
const countOf = (n,label) => n+' '+label+(n === 1 ? '' : 's')
function materialFor(plan) {
  return notes.filter(n => matchesAny(plan.decks,n.deck) && plan.tags.every(tag => tagsOf(n).includes(tag)))
}
function activeClasses(plan) {
  if (plan.classes?.length) return plan.classes
  return Object.keys(groups).filter(group => groups[group].some(type => plan.types.includes(type)))
}
function studyTarget(note) {
  if (entry(note)?.group !== 'Nouns') return note.target
  return nounExpression(note,note.link) ?? note.target
}
function question(card) {
  const n = notes[card.noteId]
  if (card.type === 'Recognition') return {...card,prompt:studyTarget(n),answer:n.meaning}
  if (card.type === 'Production') return {...card,prompt:n.meaning,answer:studyTarget(n)}
  return card
}
function preview(plan) {
  const material = materialFor(plan)
  const scope = activeClasses(plan)
  const cards = [], missing = []
  for (const n of material) {
    const word = entry(n)
    if (!matchesAny(scope,word?.group)) continue
    const noteId = notes.indexOf(n)
    for (const type of plan.types) {
      const basic = directions.includes(type)
      const forms = basic ? [{type}] : (word?.forms || []).filter(f => f.type === type)
      for (const [variant,form] of forms.entries()) {
        const keys = refine[type] || []
        if (keys.some(k => form[k] && !matchesAny(plan[k],form[k]))) continue
        const key = [noteId,type,basic ? '' : n.link,...keys.map(k=>form[k]),variant].join('/')
        if (hiddenCards.get(key) > Date.now()) continue
        if (type === 'Production' && n.missing) missing.push(n)
        cards.push({...form,noteId,key,word:n.link})
      }
    }
  }
  return {cards,missing,material}
}
function describe(plan) {
  return [plan.decks.map(i=>decks[i]?.name || 'Removed deck').join(', ') || 'All decks',
    ...plan.tags.map(t=>'#'+t),...(plan.classes || []),...plan.types,
    ...Object.keys(refinementNames).flatMap(k=>plan[k] || [])].join(' · ')
}
function equivalent(plan) {
  return saved.find(item => criteria.every(key => {
    const a = item[key] || [], b = plan[key] || []
    return a.length === b.length && a.every(v=>b.includes(v))
  }))
}

let selection
function resetSelection() {
  selection = Object.fromEntries(criteria.map(k=>[k,[]]))
  selection.types = [...directions]
}
function objectives() {
  resetSelection()
  return `<form id="plan">
    <div class="line"><h2>Study material</h2>${button('Reset','resetSelection(); refreshPlan()')}</div>
    <div id="material" class="stack"></div>
    <h2>What to practise</h2>
    <div id="practice" class="panel stack"></div>
    <div id="counts" aria-live="polite"></div>
    <label class="line"><input type="checkbox" name="remember" onchange="refreshPlan()">Save as filter</label>
    <label id="filter-title" hidden>Filter name<input name="titleText"></label>
    <button class="primary" id="begin">Start session</button>
  </form>`
}
function pillGroup(key,title,items) {
  if (!items.length) return ''
  return `<fieldset><legend>${title}</legend>${items.map(({value,count})=>{
    const on = selection[key].includes(value)
    return `<button type="button" class="pill" data-key="${key}" data-value="${escapeText(value)}"
      aria-pressed="${on}" ${count === 0 && !on ? 'disabled' : ''}>
      <span aria-hidden="true">${on ? '✓ ' : ''}</span>${escapeText(value)}${count === undefined ? '' : ' · '+count}</button>`
  }).join('')}</fieldset>`
}
function togglePill(control) {
  const {key,value} = control.dataset
  const list = selection[key]
  if (list.includes(value)) list.splice(list.indexOf(value),1)
  else list.push(value)
  refreshPlan()
  const replacement = [...$('#plan').querySelectorAll('[data-key]')].find(el=>el.dataset.key===key && el.dataset.value===value)
  replacement?.focus({preventScroll:true})
}
function chooseDecks() {
  modal(`<h2>Choose decks</h2>
    <label>Search decks<input id="search-decks" type="search" placeholder="Name or language"></label>
    <p>Choose any combination. Leave empty for all decks.</p>
    <div id="deck-list">${decks.map((d,i)=>`<label class="line">
      <input type="checkbox" value="${i}" ${selection.decks.includes(i) ? 'checked' : ''}>
      <span>${escapeText(d.name)}<small>${pair(i)} · ${countOf(notes.filter(n=>n.deck===i).length,'note')}</small></span></label>`).join('')}</div>
    <p id="no-decks" hidden>No matching decks.</p>
    <div class="line">${button('Clear','clearDecks()')}${button('Apply','applyDecks()',true)}</div>`)
  $('#search-decks').oninput = e => {
    const query = e.target.value.trim().toLowerCase()
    const rows = [...document.querySelectorAll('#deck-list label')]
    for (const row of rows) row.hidden = !row.textContent.toLowerCase().includes(query)
    $('#no-decks').hidden = rows.some(row=>!row.hidden)
  }
}
function clearDecks() {
  document.querySelectorAll('#deck-list input').forEach(input=>input.checked=false)
}
function applyDecks() {
  selection.decks = [...document.querySelectorAll('#deck-list input:checked')].map(el=>Number(el.value))
  $('dialog').close()
  refreshPlan()
  $('#material button').focus({preventScroll:true})
}
function practiceGroups(material) {
  const counts = Object.keys(groups).map(value=>({value,count:material.filter(n=>entry(n)?.group===value).length}))
  const classes = counts.filter(c=>c.count || selection.classes.includes(c.value))
  let html = pillGroup('classes','Word types · notes',classes)
  if (classes.length) html += '<p>Choose one or more types to narrow your practice.</p>'
  html += pillGroup('types','Note cards',directions.map(value=>({value})))
  let firstExercise = true
  for (const {value:group,count} of counts) {
    const active = matchesAny(selection.classes,group)
    const words = material.map(entry).filter(w=>w?.group===group)
    const german = words.some(w=>w.language==='German')
    const forms = words.flatMap(w=>w.forms)
    const types = []
    let controls = ''
    for (const value of groups[group]) {
      const supported = active && count && (value !== 'Declension' || german)
      const enabled = supported && selection.types.includes(value)
      if (!supported) selection.types = selection.types.filter(t=>t!==value)
      if (supported) types.push({value,count:forms.filter(f=>f.type===value).length})
      for (const key of refine[value] || []) {
        const options = !enabled ? [] : key === 'tenses'
          ? [...new Set(words.flatMap(w=>tenses[w.language]))]
          : !german ? [] : key === 'strengths' ? strengths : key === 'cases' ? nounCases : cases
        selection[key] = selection[key].filter(v=>options.includes(v))
        controls += pillGroup(key,refinementNames[key],options.map(v=>({
          value:v,count:forms.filter(f=>f.type===value && f[key]===v).length
        })))
      }
    }
    if (types.length) {
      if (firstExercise) html += '<p>Numbers below show available questions for each exercise.</p>'
      firstExercise = false
      html += '<div class="stack exercise">'+pillGroup('types',group,types)+controls+'</div>'
    }
  }
  return html
}
function refreshPlan() {
  const form = $('#plan')
  const source = notes.filter(n=>matchesAny(selection.decks,n.deck))
  const tags = [...new Set([...source.flatMap(tagsOf),...selection.tags])].sort()
  const material = materialFor(selection)
  const unknown = material.filter(n=>!entry(n))
  const names = selection.decks.map(i=>decks[i].name)
  const caption = names.length > 2 ? countOf(names.length,'deck')+' selected' : names.join(', ') || 'All decks'
  $('#material').innerHTML = actionRow('Decks',caption,'chooseDecks()','dialog')+
    pillGroup('tags','Tags · match all selected',tags.map(value=>({value})))+
    `<p>${countOf(material.length,'note')} ${material.length===1 ? 'matches' : 'match'} your decks and tags.</p>`+
    (unknown.length ? actionRow('Grammar needs review',unknown.map(n=>n.target).slice(0,3).join(', ')+
      (unknown.length>3 ? ' and '+(unknown.length-3)+' more' : ''),'explainWords()','dialog') : '')
  $('#practice').innerHTML = practiceGroups(material)
  const {cards} = preview(selection)
  const existing = equivalent(selection)
  const scope = activeClasses(selection)
  const noteCount = new Set(cards.map(c=>c.noteId)).size
  $('#counts').innerHTML = `<strong>${countOf(cards.length,'question')} · ${countOf(noteCount,'note')}</strong>
    ${scope.length ? '<p>Practising only '+scope.join(', ').toLowerCase()+'.</p>' : ''}
    ${cards.length ? actionRow('Preview questions','Grouped by note','previewQuestions()','dialog') :
      '<p>'+(!selection.types.length ? 'Choose what to practise.' : 'No questions match. Change your choices or reset.')+'</p>'}`
  form.onclick = e => {
    const pill = e.target.closest('[data-key]')
    if (pill) togglePill(pill)
  }
  form.onsubmit = e => {
    e.preventDefault()
    const plan = structuredClone(selection)
    plan.name = form.remember.checked && form.titleText.value.trim() || describe(plan)
    start(plan,form.remember.checked)
  }
  $('#filter-title').hidden = !form.remember.checked
  form.titleText.readOnly = !!existing
  form.titleText.oninput = () => form.titleText.dataset.custom = form.titleText.value
  form.titleText.value = existing?.name || form.titleText.dataset.custom || describe(selection)
  const begin = $('#begin')
  begin.disabled = !cards.length
  begin.textContent = form.remember.checked && !existing ? 'Save and start' : 'Start session'
}
function explainWords() {
  const unknown = materialFor(selection).filter(n=>!entry(n))
  function reason(n) {
    if (!candidates(n).length) return 'No dictionary match available.'
    if (n.unlinked) return 'No word chosen. Check Grammar in Edit note.'
    if (n.hint) return 'The imported hint conflicts with the dictionary. Check Grammar in Edit note.'
    return 'More than one meaning is possible. Choose the word in Edit note.'
  }
  modal(`<h2>Grammar needs review</h2>
    <p>These notes are left out of word type and grammar exercises until the app can identify the intended word. They still work for recognition and production when you leave word types and grammar unselected.</p>
    ${unknown.map(n=>`<div><b>${escapeText(n.target)}</b> · ${escapeText(n.meaning)}
      <small>${reason(n)}</small></div>`).join('')}`)
}
const languageCodes = {English:'en',French:'fr',German:'de',Italian:'it',Spanish:'es'}
const typeNames = {
  French:{Recognition:'Reconnaissance', Production:'Production', Gender:'Genre', Plural:'Pluriel',
    Declension:'Déclinaison', Conjugation:'Conjugaison', Agreement:'Accord'},
  German:{Recognition:'Wiedererkennen', Production:'Produktion', Gender:'Genus', Plural:'Plural',
    Declension:'Deklination', Conjugation:'Konjugation', Agreement:'Adjektivdeklination'},
  Italian:{Recognition:'Riconoscimento', Production:'Produzione'},
  Spanish:{Recognition:'Reconocimiento', Production:'Producción'}
}
function cardContent(card,showAnswer = false) {
  const {type,prompt,answer,genderLabel,cues = []} = question(card)
  const note = notes[card.noteId]
  const {target,base} = decks[note.deck]
  const lang = languageCodes[target]
  const baseLang = languageCodes[base]
  const promptLang = type === 'Production' ? baseLang : lang
  const answerLang = type === 'Recognition' ? baseLang : lang
  const label = typeNames[target]?.[type] || type
  const meaning = type === 'Gender' || type === 'Plural'
  return `<small lang="${lang}">${label}</small>
    <b lang="${showAnswer ? answerLang : promptLang}">${escapeText(showAnswer ? answer : prompt)}</b>
    ${showAnswer ? `<strong lang="${promptLang}">${escapeText(prompt)}</strong>` : ''}
    ${cues.map(cue=>`<em lang="${lang}">${escapeText(cue)}</em>`).join('')}
    ${meaning ? `<em lang="${baseLang}">${escapeText(note.meaning)}</em>` : ''}
    ${showAnswer && genderLabel ? `<em lang="${lang}">${escapeText(genderLabel)}</em>` : ''}`
}
function previewQuestions() {
  const {cards} = preview(selection)
  const rows = new Map()
  for (const card of cards) {
    if (!rows.has(card.noteId)) rows.set(card.noteId,[])
    rows.get(card.noteId).push('<div class="preview-card">'+cardContent(card)+'</div>')
  }
  modal('<h2>Preview questions</h2><div class="question-list">'+[...rows.values()].map(list=>
    '<section class="panel">'+list.join('')+'</section>').join('')+'</div>')
}
