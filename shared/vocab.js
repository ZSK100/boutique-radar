// Vocabulary used by BOTH the daily job search (Node) and the CV matcher (browser).
// Each skill: [label, regex source]. Matching is case-insensitive on word boundaries.
export const SKILLS = [
  ['Excel', 'excel|spreadsheets?'], ['PowerPoint', 'power ?point'], ['Microsoft Office', 'microsoft office|ms office|office 365|microsoft 365'],
  ['Financial modelling', 'financial model(?:s|ling|ing)?|dcf|lbo|three[- ]statement'], ['Valuation', 'valuations?|comparable compan(?:y|ies)|precedent transactions'],
  ['M&A', 'm&a|mergers? (?:and|&) acquisitions?|deal analysis'], ['Accounting', 'accounting|accountancy|bookkeeping|aca|acca|cima'],
  ['Audit', 'audit(?:s|ing|or)?'], ['Tax', 'tax(?:ation)?'], ['Financial reporting', 'financial report(?:s|ing)|management accounts|reconciliations?'],
  ['Budgeting', 'budget(?:s|ing)?|forecasting'], ['Economics', 'economics?|macroeconomics?|microeconomics?'], ['Econometrics', 'econometrics?|regression analysis|stata|eviews'],
  ['Risk analysis', 'risk (?:analysis|management|assessment|modelling)|credit risk'], ['Bloomberg', 'bloomberg'], ['Equity research', 'equity research|stock pitch(?:es)?|investment research'],
  ['Data analysis', 'data analy(?:sis|tics|sing|st)|analy[sz](?:e|ing) (?:complex )?data|data sets?|datasets?'], ['SQL', 'sql|postgres(?:ql)?|mysql'], ['Python', 'python|pandas|numpy'],
  ['R', 'r studio|rstudio|r programming|(?:python|sql|or|and|,) r(?=[\\s,.;)]|$)'], ['Power BI', 'power ?bi'], ['Tableau', 'tableau'], ['Statistics', 'statistics|statistical|hypothesis testing'],
  ['Machine learning', 'machine learning|deep learning|neural networks?|scikit'], ['JavaScript', 'javascript|typescript|node\\.?js'], ['React', 'react(?:\\.js|js)?(?! to)'],
  ['Java', 'java'], ['C++', 'c\\+\\+'], ['C#', 'c#|\\.net'], ['HTML/CSS', 'html5?|css'], ['Git', 'git|github|gitlab'], ['Cloud', 'aws|azure|gcp|google cloud|cloud platforms?'],
  ['Software development', 'software (?:development|engineering|developer|engineer)|programming|coding'], ['Testing', 'unit test(?:s|ing)|software testing|qa testing'], ['Cyber security', 'cyber ?security|information security|infosec'],
  ['AI tools', 'chatgpt|generative ai|prompt engineering|ai tools|llms?'], ['CAD', 'autocad|solidworks|\\bcad\\b|catia|fusion 360'], ['Revit', 'revit|\\bbim\\b'], ['MATLAB', 'matlab|simulink'],
  ['Building physics', 'building physics|ies(?: ve| virtual environment)?|thermal model(?:ling)?|thermodynamics'], ['Mechanical engineering', 'mechanical engineering|mechanical design'], ['Electrical engineering', 'electrical engineering|electronics|circuit design'],
  ['Civil engineering', 'civil engineering|structural engineering'], ['Sustainability', 'sustainab(?:le|ility)|net zero|carbon|\\besg\\b|life cycle assessment'], ['BREEAM', 'breeam'],
  ['Ecology surveys', 'ecolog(?:y|ical|ist)|habitat surveys?|protected species|phase 1|ukhab'], ['Plant identification', 'botan(?:y|ical|ist)|plant identification|\\bfisc\\b'], ['Biodiversity Net Gain', 'biodiversity net gain|\\bbng\\b'],
  ['GIS', '\\bgis\\b|arcgis|qgis'], ['Fieldwork', 'field ?work|field surveys?|surveying'], ['Lab work', 'laborator(?:y|ies)|\\blab\\b|pcr|hplc|assays?'], ['Clinical research', 'clinical (?:research|trials?)|\\bgcp\\b training'],
  ['Research', 'research(?:er|ing)?|literature reviews?|dissertation'], ['Report writing', 'report writing|technical report(?:s|ing)|written reports?|wrote reports?'], ['Writing', 'copywriting|editorial|journalism|blog(?:s|ging)?|content writing|written communication|writing skills|essay'],
  ['Proofreading', 'proof ?read(?:ing)?|copy ?edit(?:ing)?'], ['Marketing', 'marketing|brand management'], ['Social media', 'social media|instagram|tiktok|linkedin content|content calendar'], ['SEO', '\\bseo\\b|google analytics|search engine optimi[sz]ation'],
  ['Paid ads', 'meta ads|google ads|paid social|\\bppc\\b'], ['Email marketing', 'mailchimp|email marketing|\\bedm\\b|newsletters?'], ['PR', 'public relations|press releases?|media relations|\\bpr\\b (?:agency|campaign|internship|experience)'],
  ['Media monitoring', 'press clippings|media coverage|news agenda|current affairs'], ['Graphic design', 'graphic design|photoshop|illustrator|indesign|adobe creative|canva'], ['UX design', '\\bux\\b|\\bui\\b design|figma|wireframes?|user research'],
  ['Video editing', 'video edit(?:ing|or)?|premiere pro|final cut|davinci|after effects'], ['Events', 'events? (?:management|planning|coordination)|organi[sz](?:ed|ing) events?|events'], ['Production', 'production (?:assistant|coordination|support)|logistics'],
  ['Sales', 'sales|cold call(?:s|ing)|business development|lead generation'], ['CRM', '\\bcrm\\b|salesforce|hubspot'], ['Customer service', 'customer (?:service|support|care|experience)|retail assistant|hospitality'], ['Complaint handling', 'complaints?'],
  ['Client work', 'clients?|client[- ]facing|account management'], ['Stakeholder management', 'stakeholders?'], ['Project management', 'project (?:management|manager|planning|coordination)|prince2|agile|scrum'],
  ['Consulting', 'consult(?:ing|ancy|ant)|case stud(?:y|ies)|casecoach|case competition'], ['Strategy', 'strateg(?:y|ic)|market (?:entry|sizing|research)'], ['Process improvement', 'process improvement|lean|six sigma'],
  ['Policy', 'policy|public affairs|government relations|think tank'], ['Legal research', 'legal research|contract law|\\blaw\\b|llb|paralegal|moot(?:ing)?'], ['Compliance', 'compliance|\\bkyc\\b|\\baml\\b|regulat(?:ion|ory)'],
  ['Fundraising', 'fundrais(?:ing|er)|grant applications?'], ['Administration', 'administrat(?:ion|ive|or)|diary management|minute taking|data entry'], ['Databases', 'databases?|record keeping|sharepoint'],
  ['Recruitment', 'recruit(?:ment|er|ing)|talent acquisition'], ['Teaching', 'teaching|tutor(?:ing|ed)?|mentoring|lesson plans?'], ['Procurement', 'procurement|supply chain|sourcing'], ['Property', 'property|real estate|chartered surveyor|\\brics\\b'],
  ['Presenting', 'present(?:ing|ed|ation|ations)|public speaking|pitch(?:ed|ing)'], ['Teamwork', 'team ?work|team player|collaborat(?:e|ed|ing|ion|ively)|worked in a team'], ['Leadership', 'leadership|led a|president|captain|committee|managed a team'],
  ['Problem solving', 'problem[- ]solving|solve problems|analytical'], ['Attention to detail', 'attention to detail|accuracy|meticulous'], ['Organisation', 'organi[sz]ation(?:al)? skills|time management|multi-?task|competing (?:deadlines|priorities)|highly organi[sz]ed'], ['Communication', 'communication skills|communicat(?:e|ed|ing|or)'], ['Languages', 'fluent in|bilingual|french|german|spanish|mandarin|arabic|italian']
];
// Generic skills nearly every advert asks for: worth less in the score.
export const SOFT = new Set(['Teamwork', 'Leadership', 'Problem solving', 'Attention to detail', 'Organisation', 'Communication', 'Presenting', 'Microsoft Office', 'Client work']);

export const SECTORS = {
  'Finance & investment': 'financ(?:e|ial)|invest(?:ment|ing|or)|bank(?:ing)?|private equity|venture capital|hedge fund|trad(?:er|ing)|asset management|wealth|credit|fund|equity|capital markets|treasury|actuar|insurance|underwrit|fintech|pricing analyst',
  'Consulting & strategy': 'consult(?:ing|ancy|ant)|strategy|advisory|transformation|economist|economic',
  'Accounting & tax': 'account(?:ant|ing|ancy|s assistant|s payable|s receivable)|audit|tax|bookkeep|payroll',
  'Technology & data': 'software|developer|data (?:analyst|scien|engineer|consultant)|machine learning|\\bai\\b|cyber|devops|\\bit\\b|technology|programmer|full[- ]?stack|front[- ]?end|back[- ]?end|\\bqa\\b|cloud|product (?:analyst|manager)|solutions engineer',
  'Engineering': '(?:mechanical|electrical|civil|structural|chemical|manufacturing|design|process|hardware|electronics|aerospace|automotive|systems|fire|building|project|field|test) engineer|engineering|physicist',
  'Environment & energy': 'ecolog|environment|sustainab|climate|renewable|energy|botan|conservation|carbon|breeam|geolog|arboricult',
  'Marketing & PR': 'marketing|strategic communications|\\bpr\\b|public relations|communications|social media|brand|content|\\bseo\\b|advertising|campaign|account executive',
  'Media & publishing': 'publish|editor|journalis|broadcast|film|\\btv\\b|radio|production assistant|publicity|literary',
  'Arts & design': 'design(?:er)?|artist|creative|museum|gallery|theatre|animator|illustrat|architect(?:ural)? assistant|fashion',
  'Law & compliance': 'legal|paralegal|solicitor|law|compliance|\\bkyc\\b|\\baml\\b|financial crime|regulatory',
  'Policy & charity': 'human rights|advocacy|policy|public affairs|charit|campaigns officer|fundrais|think tank|parliament|government|ngo|membership',
  'Science & health': 'scien(?:ce|tist)|laborator|clinical|biolog|chemis|pharma|medical|health|biotech|psycholog|nutrition',
  'Sales & business development': 'sales|business development|\\bsdr\\b|\\bbdr\\b|partnerships|lettings|estate agent',
  'People & recruitment': 'recruit|talent|\\bhr\\b|human resources|people (?:team|operations|assistant|advisor)',
  'Property & construction': 'property|real estate|surveyor|construction|planning|planner|quantity',
  'Education': 'teach|tutor|education|academic|lecturer|school|learning',
  'Operations & support': 'operations|administrat|customer|support|coordinator|logistics|supply chain|procurement|office|assistant'
};

// Average advertised graduate salaries, used only when an advert gives no figure.
export const BENCHMARKS = (() => {
  const L = { name: 'ISE averages via Prospects Luminate', url: 'https://luminate.prospects.ac.uk/graduate-salaries-in-the-uk' };
  const T = { name: 'ISE sector figures via targetjobs', url: 'https://targetjobs.co.uk/career-sectors/retail-buying-and-merchandising/advice/324077-retail-graduate-salaries-which-retail-employer-pays-the-most' };
  const H = { name: 'Higherin average graduate scheme pay', url: 'https://higherin.com/careers-advice/exploring-options/highest-paid-graduate-schemes-jobs' };
  const b = (amount, s) => ({ amount, source: s.name, url: s.url });
  return {
    'Finance & investment': b(36492, L), 'Consulting & strategy': b(36492, L), 'Accounting & tax': b(36492, L), 'Technology & data': b(34475, L), 'Science & health': b(30700, L),
    'Engineering': b(31695, L), 'Environment & energy': b(31695, L), 'Property & construction': b(29133, L), 'Policy & charity': b(28865, L), 'Law & compliance': b(47000, T),
    'Marketing & PR': b(32421, H), 'Arts & design': b(33758, H), 'People & recruitment': b(33524, H)
  };
})();

const cache = new Map();
const rx = src => { if (!cache.has(src)) cache.set(src, new RegExp(`(?<![a-z0-9])(?:${src})(?![a-z0-9])`, 'i')); return cache.get(src); };
export const findSkills = text => { const t = String(text || ''); return SKILLS.filter(([, r]) => rx(r).test(t)).map(([n]) => n); };
export const countTerms = (text, src) => (String(text || '').match(new RegExp(`(?<![a-z0-9])(?:${src})`, 'gi')) || []).length;
/** The advert's own words for a skill, e.g. Statistics -> "hypothesis testing". */
export const phraseFor = (name, text) => { const r = SKILLS.find(([n]) => n === name)?.[1]; return r ? String(text || '').match(rx(r))?.[0] || '' : ''; };
