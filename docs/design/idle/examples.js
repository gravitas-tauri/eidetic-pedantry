// Small, hand-written examples for the prototype. One representative subject per tense.
const extraDecks = [
  ['French cafés','French','Ordering food and describing a meal.'],
  ['French on the move','French','Travel verbs from the conversation course.'],
  ['Berlin weekend','German','Getting around the city by train.'],
  ['German at home','German','Common objects for practising German cases.'],
  ['German conversations','German','Verbs from the weekly conversation group.'],
  ['German descriptions','German','Describing rooms and places.']
]
const cases = ['Nominative','Accusative','Dative','Genitive']
const nounCases = cases.slice(1)
const germanCases = ['Nominativ','Akkusativ','Dativ','Genitiv']
const strengths = ['Strong','Weak','Mixed']
const tenses = {
  French:['Present','Passé composé'],
  German:['Present','Simple past','Perfect','Pluperfect','Future I']
}
const vocabulary = new Map()
const examples = []
function withoutArticle(text) {
  return text.replace(/^(?:(?:la|le|les|der|das|die) |l[’'])/i,'')
}
function formKey(text) {
  return text.trim().normalize('NFC').toLowerCase().replaceAll("'", "’")
}
// Match the supplied article when present. Bare shared spellings prefer singular.
function nounExpression(note,word) {
  const {plural,pluralOnly} = vocabulary.get(word)
  const key = formKey(note.target)
  const bare = key === withoutArticle(key)
  const matches = form => formKey(bare ? withoutArticle(form) : form) === key
  if (!pluralOnly && note.hint !== 'plural' && matches(word)) return word
  if (note.hint !== 'singular' && matches(plural)) return plural
}
function addExample(deck,word,meaning,tags) {
  examples.push({deck,link:word,target:withoutArticle(word),meaning,tags})
}
function noun(deck,word,meaning,tags,plural,forms,{pluralOnly=false,gender:explicitGender}={}) {
  const article = word.split(' ')[0]
  const gender = explicitGender ?? {la:'feminine',le:'masculine',der:'masculine',die:'feminine',das:'neuter'}[article]
  const language = ['der','die','das'].includes(article) ? 'German' : 'French'
  const details = ['noun',pluralOnly ? 'plural only' : gender]
  const genderLabel = word.startsWith('l’') ? {feminine:'Féminin',masculine:'Masculin'}[gender] : undefined
  const formsList = pluralOnly ? [] : [
    {type:'Gender',prompt:'___ '+withoutArticle(word),answer:word,genderLabel},
    {type:'Plural',prompt:word,answer:plural}
  ]
  if (forms) nounCases.forEach((value,i) => {
    const base = {type:'Declension',cases:value,prompt:word}
    forms[i].forEach((answer,index) => {
      if (answer) formsList.push({...base,cues:[germanCases[i+1],index ? 'Plural' : 'Singular'],answer})
    })
  })
  vocabulary.set(word,{language,group:'Nouns',details,forms:formsList,plural,pluralOnly})
  if (deck !== null) addExample(deck,word,meaning,tags)
}
noun(1,'la tour','tower','Double meanings','les tours')
noun(1,'le tour','turn','Double meanings','les tours')
noun(null,'la gare','','','les gares')
noun(null,'le train','','','les trains')
noun(null,'le pont','','','les ponts')
noun(null,'la rue','','','les rues')
noun(1,'la maison','house','Home, Places','les maisons')
noun(2,'le café','coffee','Food, Paris','les cafés')
noun(2,'la pomme','apple','Food','les pommes')
noun(4,'der Zug','train','Travel, Berlin','die Züge',[['den Zug','die Züge'],['dem Zug','den Zügen'],['des Zuges','der Züge']])
noun(4,'die Stadt','city','Travel, Places, Berlin','die Städte',[['die Stadt','die Städte'],['der Stadt','den Städten'],['der Stadt','der Städte']])
noun(5,'das Haus','house','Home, Places','die Häuser',[['das Haus','die Häuser'],['dem Haus','den Häusern'],['des Hauses','der Häuser']])
noun(5,'der Tisch','table','Home','die Tische',[['den Tisch','die Tische'],['dem Tisch','den Tischen'],['des Tisches','der Tische']])
noun(1,'l’école','school','Noun examples','les écoles',null,{gender:'feminine'})
noun(5,'der Lehrer','teacher','Noun examples','die Lehrer',[
  ['den Lehrer','die Lehrer'],['dem Lehrer','den Lehrern'],['des Lehrers','der Lehrer']
])
noun(5,'die Eltern','parents','Noun examples','die Eltern',[
  [null,'die Eltern'],[null,'den Eltern'],[null,'der Eltern']
],{pluralOnly:true})
examples.push(
  {deck:5,link:'der Lehrer',target:'die Lehrer',meaning:'teachers',tags:'Noun examples'},
  {deck:5,link:'das Haus',target:'die Häuser',meaning:'houses',tags:'Noun examples'}
)
function verb(deck,word,meaning,tags,answers) {
  const language = deck < 4 ? 'French' : 'German'
  const forms = answers.map((answer,i) => ({
    type:'Conjugation',tenses:tenses[language][i],
    prompt:word,answer,
    cues:language === 'French' ? [['Présent','Passé composé'][i],'je']
      : [['Präsens','Präteritum','Perfekt','Plusquamperfekt','Futur I'][i],'ich']
  }))
  vocabulary.set(word,{language,group:'Verbs',details:['verb'],forms})
  addExample(deck,word,meaning,tags)
}
verb(1,'parler','to speak','Conversation',['je parle','j’ai parlé'])
verb(2,'manger','to eat','Food',['je mange','j’ai mangé'])
verb(3,'aller','to go','Travel',['je vais'])
verb(3,'partir','to leave','Travel',['je pars'])
verb(4,'fahren','to travel by vehicle','Travel, Berlin',['ich fahre','ich fuhr','ich bin gefahren','ich war gefahren','ich werde fahren'])
verb(6,'lernen','to learn','Conversation',['ich lerne','ich lernte','ich habe gelernt','ich hatte gelernt','ich werde lernen'])
verb(6,'sprechen','to speak','Conversation',['ich spreche','ich sprach','ich habe gesprochen','ich hatte gesprochen','ich werde sprechen'])
function adjective(deck,word,meaning,tags,feminine) {
  const language = feminine ? 'French' : 'German'
  const forms = []
  if (feminine) {
    for (const [gender,number,answer] of [['Féminin','Singulier',feminine],['Masculin','Pluriel',word+'s'],['Féminin','Pluriel',feminine+'s']]) {
      forms.push({type:'Agreement',prompt:word,cues:[gender,number],answer})
    }
  } else {
    // Masculine singular phrases, in the order of the four cases above.
    const patterns = [
      ['-er','-en','-em','-en'],
      ['der -e','den -en','dem -en','des -en'],
      ['ein -er','einen -en','einem -en','eines -en']
    ]
    strengths.forEach((strength,i) => cases.forEach((value,j) => forms.push({
      type:'Agreement',strengths:strength,adjectiveCases:value,
      prompt:word,cues:[['Stark','Schwach','Gemischt'][i],germanCases[j],'Maskulinum','Singular'],
      answer:patterns[i][j].replace('-',word)
    })))
  }
  vocabulary.set(word,{language,group:'Adjectives',details:['adjective'],forms})
  addExample(deck,word,meaning,tags)
}
adjective(1,'petit','small','Home','petite')
adjective(2,'chaud','hot','Food','chaude')
adjective(4,'schnell','fast','Travel, Berlin')
adjective(7,'klein','small','Home')
adjective(7,'hell','bright','Home')
