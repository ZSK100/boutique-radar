// Works out whether a job needs coding, from the advert's own words, so a reader knows before they apply.
const LANGS = [['Python', /\bpython\b/i], ['R', /\bR ?Studio\b|\bR\b(?=\s*(?:,|\/|or\b|and\b)\s*(?:and\s+|or\s+)?(?:Python|SQL|SAS|SPSS|Stata|MATLAB|Julia|Excel|Tableau|Power))|(?<=\b(?:Python|SQL|SAS|SPSS|Stata|MATLAB|Julia|Excel)\s*(?:,|\/|or|and|,\s*or|,\s*and|\()\s*)R\b(?!\s*&|&)|(?<=\b(?:in|using|with|like|as) )R\b(?=\s*[.,;)]|\s+(?:is|or|and|programming))/], ['SQL', /\b(?:sql|postgres(?:ql)?|mysql)\b/i], ['Java', /\bjava\b(?!\s?script)/i], ['JavaScript', /\b(?:javascript|typescript|node\.?js|react(?:\.?js)?(?=[\s,.;/)](?!to\b)))\b|\bReact Native\b/i], ['C++', /\bc\+\+/i], ['C#', /\bc#|(?<![\w])\.net\b|\basp\.net\b/i], ['MATLAB', /\bmatlab\b/i], ['VBA', /\bvba\b/i], ['SAS', /\bSAS\b/], ['Stata', /\bstata\b/i], ['Go', /\bgolang\b|(?<=[,/]\s?|\b(?:or|and|in|using) )Go\b(?=\s*[,/.)]|\s+(?:or|and)\s+[A-Z])/], ['Rust', /\bRust\b/], ['Scala', /\bscala\b(?!b)/i], ['Kotlin', /\bkotlin\b/i], ['Swift', /\bSwift(?:UI)?\b(?!ly)/], ['PHP', /\bphp\b/i], ['Ruby', /\bruby\b/i], ['HTML/CSS', /\bhtml5?\b|\bcss3?\b/i]];
const OPTIONAL = /nice[- ]to[- ]have|desirable|\bbonus\b|\ba plus\b|\bplus\b(?=[.\s]*$)|advantage|preferred|preferably|beneficial|helpful|ideally|not (?:required|essential|necessary|a must)|(?:keen|willing(?:ness)?|eager|want|happy) to (?:learn|pick up)|would be (?:great|good|useful)|extra (?:credit|points)|useful/i;
const LEARN = /\b(?:you(?:['’]ll| will) (?:gain|learn|develop|get|receive|be (?:taught|trained))|opportunity to (?:learn|develop)|learning (?:sql|python|r\b|to code)|training (?:sessions?|in)|training you|topics include|we(?:['’]ll| will) (?:teach|train))/i;
const WANTS = /\b(?:must|requir\w*|essential|proficien\w*|strong|solid|excellent|good|working|hands[- ]on|experienced?|skills?|knowledge|fluen\w*|comfortable|confident|competen\w*|familiar\w*|understanding|ability to|able to|you (?:have|can|know|write))\b/i;
const NEED_HEAD = /requirement|qualification|essential|must[- ]have|what (?:you|we|they)(?:['’]?(?:ll|re|ve))? (?:need|bring|have|looking|look|ask|want)|looking for|about you|who you are|you (?:have|bring|are)|your (?:skills|profile|experience|background)|skills|experience|ideal/i;
const CODE_JOB = /\b(?:software|developer|programmer|full[- ]?stack|front[- ]?end|back[- ]?end|(?:data|machine learning|ml|ai|genai|devops|platform|platforms|mobile|ios|android|deployed|computer vision) engineer|computer vision|quantitative (?:developer|researcher)|quant (?:developer|research))\b/i;
const NONE = /\b(?:no|without) (?:prior |previous |any )?(?:coding|programming)(?: (?:or|and) \w+)? (?:experience|knowledge|background|skills?)|(?:coding|programming)(?: experience| knowledge| skills?)? (?:is |are )?not (?:required|needed|necessary|essential)|you (?:do not|don['’]t) need (?:any |to know (?:how to )?)?(?:coding|programming|code)/i;
const GENERIC = /\b(?:coding|programming|scripting) (?:skills?|experience|abilit(?:y|ies)|languages?|knowledge|background)|\b(?:able to|can|ability to|experience) (?:write |writing )?(?:clean |production |good )?code\b|\bsoftware engineering (?:skills|experience|fundamentals)/i;
/** -> null when coding never comes up, else { level: 'needed' | 'helpful' | 'used' | 'none', langs: [...], says } */
export function codingNeed(title, text) {
  const best = new Map(), rank = { used: 1, helpful: 2, needed: 3 }; let mode = '', says = '', saysRank = 0, generic = 0;
  const lines = String(text || '').split('\n');
  for (const line of lines) {
    const l = line.trim(); if (!l) continue; const bullet = /^[•\-–*·]/.test(l);
    if (!bullet && l.length < 70 && !/[.;]$/.test(l)) mode = OPTIONAL.test(l) || /\bbonus|extra\b/i.test(l) ? 'helpful' : NEED_HEAD.test(l) ? 'needed' : /[a-z]/i.test(l) && l.length > 3 ? '' : mode;
    for (const s of l.split(/(?<=[.!?])\s+(?=[A-Z])|(?<=;)\s+|(?<=,)\s+(?=(?:familiar\w*|ideally|preferably|knowledge|experience|exposure)\b)/)) {
      const found = LANGS.filter(([, r]) => r.test(s)).map(([n]) => n), gen = GENERIC.test(s); if (!found.length && !gen) continue;
      const level = LEARN.test(s) ? 'used' : OPTIONAL.test(s) || mode === 'helpful' ? 'helpful' : mode === 'needed' || WANTS.test(s) ? 'needed' : 'used';
      if (gen && !NONE.test(s)) generic = Math.max(generic, rank[level]);
      for (const f of found) if (rank[level] > (rank[best.get(f)] || 0)) best.set(f, level);
      if (rank[level] > saysRank && !NONE.test(s)) { saysRank = rank[level]; says = s.replace(/^[•\-–*·\s]+/, '').replace(/[,;:\s]+$/, '').slice(0, 220); }
    }
  }
  const at = lv => [...best].filter(([, v]) => v === lv).map(([n]) => n), none = String(text || '').match(NONE);
  if (none && !at('needed').length) return { level: 'none', langs: [], says: none[0] };
  const code = CODE_JOB.test(title);
  if (at('needed').length) return { level: 'needed', langs: at('needed'), also: at('helpful'), says };
  if (code) return { level: 'needed', langs: [...best.keys()], says };
  if (generic === 3) return { level: 'needed', langs: [...best.keys()], says };
  if (at('helpful').length || generic === 2) return { level: 'helpful', langs: at('helpful'), says };
  return at('used').length ? { level: 'used', langs: at('used'), says } : null;
}
