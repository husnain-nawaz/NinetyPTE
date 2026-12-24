const PTE_JOBS_PATH = '/pte-jobs';

export function publicJobPath(id) {
  return id ? `${PTE_JOBS_PATH}?job=${encodeURIComponent(id)}` : PTE_JOBS_PATH;
}

export function jobApplicationMailto(job, subject) {
  const address = encodeURIComponent(job.email).replace('%40', '@');
  return `mailto:${address}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
}

export function formatJobPosted(days) {
  if (days === 0) return 'Just now';
  if (days === 1) return '1 day ago';
  if (days === 7) return '1 week ago';
  return `${days} days ago`;
}

export const PTE_JOB_LISTINGS = [
  {
    id: 1,
    title: 'PTE Instructor',
    company: 'Endynamocoaching',
    email: 'federica@endynamocoaching.com',
    phone: '439337050',
    description:
      'Endynamocoaching is looking for a remote PTE instructor - are you looking for a flexible, dynamic and innovative environment? This is the right place for you.',
    type: 'Remote Work',
    location: 'Remote Work',
    postedDaysAgo: 2,
    salary: '$35 - $50 / hr (AUD)',
    experience: '2+ years PTE teaching experience',
    requirements: [
      'Demonstrated PTE Academic score of 79+ or native English fluency',
      'Experience conducting interactive online speaking and writing feedback sessions',
      'Familiarity with AI scoring metrics, speech recognition, and diagnostic practice software',
      'Strong student mentoring skills and prompt feedback delivery'
    ],
    responsibilities: [
      'Deliver one-on-one and small group online PTE coaching sessions',
      'Review student mock test scores and formulate targeted score boost plans',
      'Conduct live diagnostic sessions for Speaking (RA, RS, DI, RL) and Writing (SWT, WE)',
      'Track learner milestone achievements and test readiness'
    ]
  },
  {
    id: 2,
    title: 'Field Sales Executive - B2B (SaaS & Software Solutions)',
    company: 'NinetyPTE Education',
    email: 'careers@ninetypte.com',
    phone: '+61 470260221',
    description:
      'We are looking for a proactive, target-driven Field Sales Executive to promote our SaaS products, software solutions, and digital services to corporate clients, educational institutions, training centres, and other business partners.',
    type: 'Full Time',
    location: 'Melbourne, Australia',
    postedDaysAgo: 4,
    salary: '$65,000 - $85,000 + Super + Uncapped Commission',
    experience: '3+ years B2B SaaS / EdTech Sales',
    requirements: [
      'Proven track record in selling enterprise software, institutional portals, or white-label solutions',
      'Strong network among language academies, study abroad agencies, and test prep institutes',
      'Excellent verbal communication, consultative pitching, and deal-closing capabilities',
      'Valid Australian driver’s license and work authorization'
    ],
    responsibilities: [
      'Prospect, demo, and onboard regional coaching institutes onto NinetyPTE White-Label Software',
      'Build long-term partnerships with directors of education agencies and overseas recruiters',
      'Achieve quarterly subscription targets and coordinate technical setup with support teams',
      'Represent NinetyPTE at regional educational summits, conclaves, and expos'
    ]
  },
  {
    id: 3,
    title: 'Field Sales Executive - B2B (SaaS & Software Solutions)',
    company: 'NinetyPTE Institutional Growth',
    email: 'careers@ninetypte.com',
    phone: '+61 470260221',
    description:
      'We are looking for a proactive, target-driven Field Sales Executive to promote our SaaS products, software solutions, and digital services to corporate clients, educational institutions, training centres, and other business partners.',
    type: 'Full Time',
    location: 'Sydney, Australia',
    postedDaysAgo: 7,
    salary: '$65,000 - $85,000 + Performance Bonus',
    experience: '2+ years in Education or SaaS partnerships',
    requirements: [
      'Energetic relationship builder with passion for educational technology',
      'Experience negotiating contract terms with training institute principals',
      'Proficiency with CRM tools and structured pipeline tracking',
      'Fluency in English (multilingual skills e.g. Punjabi/Hindi is an asset)'
    ],
    responsibilities: [
      'Drive business development across New South Wales educational institutions',
      'Host interactive software product demonstrations for prospective institute owners',
      'Collaborate with marketing teams to roll out localized voucher and test promotions'
    ]
  },
  {
    id: 4,
    title: 'Senior PTE Academic & Core Master Trainer',
    company: 'Apex Global Language Institute',
    email: 'hr@apexglobaledu.com',
    phone: '+91 9876543210',
    description:
      'Apex Global is seeking an experienced PTE Master Trainer for our flagship Ludhiana campus. Lead classroom cohorts, grade essays, and assist students in achieving 79+ scores.',
    type: 'Full Time',
    location: 'Ludhiana, India',
    postedDaysAgo: 0,
    salary: '₹50,000 - ₹75,000 / month',
    experience: '3+ years classroom coaching',
    requirements: [
      'Official PTE score report showing 85+ in all communicative skills',
      'In-depth mastery of PTE Academic and PTE Core test patterns and templates',
      'Dynamic classroom delivery with student retention track record'
    ],
    responsibilities: [
      'Conduct daily batch lectures for Academic & Core cohorts',
      'Perform weekly full-length mock test score evaluations using AI tools',
      'Mentor struggling students on pronunciation, fluency, and grammar mechanics'
    ]
  },
  {
    id: 5,
    title: 'Online PTE Speaking & Pronunciation Coach',
    company: 'FluencyFirst Academy',
    email: 'recruitment@fluencyfirst.org',
    phone: '+61 391234567',
    description:
      'Part-time evening coaching role for native or high-proficiency English trainers specializing in PTE Read Aloud, Repeat Sentence, and oral fluency correction.',
    type: 'Part Time',
    location: 'Remote Work',
    postedDaysAgo: 3,
    salary: '$40 - $55 / hr (AUD)',
    experience: '1+ years speaking coaching',
    requirements: [
      'Clear acoustic diction and neutral accent comprehension',
      'Reliable high-speed broadband and professional studio microphone',
      'Patience and structured pedagogical feedback techniques'
    ],
    responsibilities: [
      'Host 45-minute 1-on-1 vocal coaching sessions via video call',
      'Provide actionable oral fluency tips and rhythm pacing strategies'
    ]
  },
  {
    id: 6,
    title: 'PTE Content Writer & Question Bank Creator',
    company: 'NinetyPTE R&D Lab',
    email: 'content@ninetypte.com',
    phone: '+61 470260221',
    description:
      'Develop authentic exam-standard question items for PTE Academic and PTE Core test banks, including Read Aloud passages, Summarize Spoken Text audios, and Fill in the Blanks.',
    type: 'Contract',
    location: 'Remote Work',
    postedDaysAgo: 5,
    salary: 'Competitive per-item / retainer fee',
    experience: 'PTE content creation or ESL curriculum design',
    requirements: [
      'Native-level command of academic and workplace English registers',
      'Strict adherence to Pearson word count, vocabulary bands, and CEFR levels',
      'Attention to detail and original, plagiarism-free item writing'
    ],
    responsibilities: [
      'Author 200+ original Reading and Listening question items monthly',
      'Provide standardized answer keys, collocation rationales, and grammar notes'
    ]
  }
];
