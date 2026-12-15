// Search-only aliases; compatibility and actual skill IDs are unchanged.
const skillAliases = {
  "Graphic Design": [
    "graphic designing",
    "graphics design",
    "graphic designer",
    "graphics"
  ],
  "UI/UX": [
    "uiux",
    "ux ui",
    "user interface",
    "user experience",
    "ui design",
    "ux design"
  ],
  "Illustration": [
    "illustrator",
    "digital illustration"
  ],
  "Branding": [
    "brand design",
    "brand identity"
  ],
  "Python Programming": [
    "python",
    "python coding"
  ],
  "Web Development": [
    "web dev",
    "web design",
    "website development",
    "web developer",
    "frontend",
    "front end"
  ],
  "Mobile Development": [
    "mobile dev",
    "app development",
    "mobile app",
    "android development"
  ],
  "JavaScript": [
    "js",
    "java script"
  ],
  "Video Editing": [
    "video editor",
    "video edit"
  ],
  "Photography": [
    "photographer",
    "photo"
  ],
  "Filmmaking": [
    "film making",
    "film production"
  ],
  "Marketing": [
    "digital marketing"
  ],
  "Entrepreneurship": [
    "startup",
    "business startup"
  ],
  "Content Strategy": [
    "content planning"
  ],
  "Writing": [
    "creative writing",
    "content writing"
  ],
  "Public Speaking": [
    "public speaker",
    "presentation skills",
    "speech"
  ],
  "Urdu": [],
  "English": [],
  "Calculus": [
    "differential calculus",
    "integral calculus"
  ],
  "Electronics": [
    "electronic circuits"
  ],
  "Physics": [],
  "Statistics": [
    "stats",
    "statistical analysis"
  ]
}
const departmentAliases = {
  "computer science": [
    "cs",
    "bscs",
    "bs cs"
  ],
  "software engineering": [
    "se",
    "bsse",
    "bs se"
  ],
  "electrical engineering": [
    "ee",
    "bsee"
  ],
  "data science": [
    "ds",
    "bsds"
  ],
  "mathematics": [
    "math",
    "maths"
  ]
}

function normalize(value) {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function near(a,b) {
  if (Math.abs(a.length-b.length)>1) return false
  if (a.length===b.length) {
    const diff=[]
    for(let i=0;i<a.length;i++) if(a[i]!==b[i]) diff.push(i)
    return diff.length<=1 || (diff.length===2 && diff[1]===diff[0]+1 && a[diff[0]]===b[diff[1]] && a[diff[1]]===b[diff[0]])
  }
  const [short,long]=a.length<b.length?[a,b]:[b,a]
  let i=0
  while(i<short.length && short[i]===long[i]) i++
  return short.slice(i)===long.slice(i+1)
}

function quality(term,word) {
  if(term===word) return 4
  if(term.length>=2 && word.startsWith(term)) return 3
  if(term.length>=4 && word.length>=4 && near(term,word)) return 1
  return 0
}

function fields(peer,scope) {
  const result=[]
  function add(value,weight,aliases=[]) {
    for(const candidate of [value,...aliases]) {
      const phrase=normalize(candidate)
      if(phrase) result.push({phrase,words:phrase.split(' '),weight})
    }
  }
  if(scope==='all') {
    add(peer.name,9)
    add(peer.dept,5,departmentAliases[normalize(peer.dept)] || [])
    add(peer.category,4)
  }
  if(scope!=='learn') for(const skill of peer.offer) add(skill,8,skillAliases[skill] || [])
  if(scope!=='teach') for(const skill of peer.want) add(skill,2,skillAliases[skill] || [])
  return result
}

export function searchScore(peer,query,scope='all') {
  const phrase=normalize(query.slice(0,160))
  if(!phrase) return 0
  const terms=[...new Set(phrase.split(' '))]
  const searchable=fields(peer,scope)
  let score=0
  for(const term of terms) {
    let best=0
    for(const field of searchable) for(const word of field.words) {
      const q=quality(term,word)
      if(q) best=Math.max(best,q*100+field.weight)
    }
    if(!best) return -1
    score+=best
  }
  const exact=searchable.filter(f=>f.phrase===phrase)
  if(exact.length) score+=20+Math.max(...exact.map(f=>f.weight))
  return score
}

/** Preserve compatibility order as a tie-breaker and never mutate the input.
 * @template T
 * @param {T[]} peers
 * @param {string} query
 * @param {'all'|'teach'|'learn'} [scope]
 * @returns {T[]}
 */
export function searchPeers(peers,query,scope='all') {
  return peers.map((peer,index)=>({peer,index,relevance:searchScore(peer,query,scope)}))
    .filter(result=>result.relevance>=0)
    .sort((a,b)=>b.relevance-a.relevance || a.index-b.index)
    .map(result=>result.peer)
}
