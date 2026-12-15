import test from 'node:test'
import assert from 'node:assert/strict'
import { searchPeers } from '../client/search.js'

const fixtures = [
  {
    "name": "Ali Raza",
    "dept": "Computer Science",
    "category": "Developers",
    "offer": [
      "Python Programming",
      "Web Development"
    ],
    "want": [
      "Graphic Design"
    ]
  },
  {
    "name": "Eman Tariq",
    "dept": "English Literature",
    "category": "Communicators",
    "offer": [
      "Writing",
      "Public Speaking"
    ],
    "want": [
      "Python Programming",
      "Filmmaking"
    ]
  },
  {
    "name": "Sami Khan",
    "dept": "Software Engineering",
    "category": "Developers",
    "offer": [
      "Python Programming",
      "JavaScript"
    ],
    "want": [
      "Branding",
      "Photography"
    ]
  },
  {
    "name": "Inaya Sheikh",
    "dept": "Architecture",
    "category": "Creatives",
    "offer": [
      "Illustration",
      "Graphic Design"
    ],
    "want": [
      "Filmmaking",
      "Photography"
    ]
  },
  {
    "name": "Noor Aziz",
    "dept": "Interaction Design",
    "category": "Creatives",
    "offer": [
      "UI/UX",
      "Illustration"
    ],
    "want": [
      "JavaScript",
      "Public Speaking"
    ]
  },
  {
    "name": "José García",
    "dept": "Data Science",
    "category": "Specialists",
    "offer": [
      "Statistics"
    ],
    "want": [
      "English"
    ]
  }
]
const names = (q,s='all',p=fixtures)=>searchPeers(p,q,s).map(x=>x.name)

test("case and whitespace normalization", () => assert.ok((()=>names('  PYTHON   PROGRAMMING  ','teach').join('|')==='Ali Raza|Sami Khan')()))
test("teacher and learner scopes are distinct", () => assert.ok((()=>names('python','teach').join('|')==='Ali Raza|Sami Khan' && names('python','learn').join('|')==='Eman Tariq')()))
test("teaching hits rank ahead of learning hits", () => assert.ok((()=>names('python','all',[fixtures[1],fixtures[0],...fixtures.slice(2)])[0]==='Ali Raza')()))
test("blank query preserves compatibility order", () => assert.ok((()=>names('   ').join('|')===fixtures.map(x=>x.name).join('|'))()))
test("exact name, partial name and reversed name", () => assert.ok((()=>names('Ali Raza')[0]==='Ali Raza' && names('raza ali')[0]==='Ali Raza' && names('ali ra')[0]==='Ali Raza')()))
test("multiword typo tolerance including transposition", () => assert.ok((()=>names('inyaa sheik')[0]==='Inaya Sheikh' && names('pyhton','teach').includes('Ali Raza'))()))
test("aliases for skills", () => assert.ok((()=>names('graphic designing','teach').join('|')==='Inaya Sheikh' && names('js','teach').join('|')==='Sami Khan' && names('uiux','teach').join('|')==='Noor Aziz')()))
test("mixed fields and acronyms", () => assert.ok((()=>names('ali python')[0]==='Ali Raza' && names('bscs')[0]==='Ali Raza')()))
test("diacritic normalization", () => assert.ok((()=>names('jose garcia')[0]==='José García')()))
test("every search term must match", () => assert.ok((()=>names('python nonexistent').length===0 && names('does not exist').length===0)()))
test("no short-word typo guessing", () => assert.ok((()=>names('zz').length===0)()))
test("current profile edits affect scope immediately", () => assert.ok((()=>{const changed={...fixtures[0],offer:["Branding"],want:["Python Programming"]};return names('python','teach',[changed]).length===0 && names('python','learn',[changed])[0]==='Ali Raza' && names('branding','teach',[changed])[0]==='Ali Raza'})()))
test("original arrays are not reordered or changed", () => assert.ok((()=>{const copy=JSON.stringify(fixtures);names('python');return JSON.stringify(fixtures)===copy})()))
test("exact hit outranks fuzzy hit", () => assert.ok((()=>names('ali','all',[{...fixtures[0],name:'Alia'},fixtures[0]])[0]==='Ali Raza')()))
