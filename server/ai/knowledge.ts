/**
 * Knowledge base for the SMB reply agent.
 *
 * Product names, families and regulatory approvals are taken from SMB
 * Corporation of India's public product and certification pages.
 *
 * ⚠ Commercial figures (MOQ, lead time, indicative price) are DEMO PLACEHOLDERS
 *   so the prototype can show realistic quoting behaviour. Before go-live these
 *   must be sourced from SMB's ERP / price master — see README "Data sources".
 */

export interface ProductFact {
  sku: string;
  name: string;
  family: 'IUD' | 'IUD Accessories' | 'Surgical' | 'Disposables' | 'Training';
  aliases: string[];
  moq: number;
  leadTimeDays: number;
  indicativeUsd: number;
  unit: string;
  approvals: string[];
  shelfLife: string;
  sterilisation: string;
  hsCode: string;
  note?: string;
}

export const CATALOGUE: ProductFact[] = [
  {
    sku: 'SMB-TCU380A',
    name: 'SMB Copper T 380A',
    family: 'IUD',
    aliases: ['tcu 380a', 'tcu380a', 'copper t', 'copper-t', 'cut 380', 'ct 380a', '380a', 'copper t 380a'],
    moq: 10_000, leadTimeDays: 35, indicativeUsd: 0.62, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745, Class Is)', 'Health Canada Licence 95711', 'ANVISA', 'MDSAP', 'UNFPA prequalified', 'CDSCO'],
    shelfLife: '5 years from date of sterilisation',
    sterilisation: 'Ethylene oxide (EO), single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-TCU380A-LD',
    name: 'SMB Copper T 380A with Loading Device',
    family: 'IUD',
    aliases: ['loading device', 'with loader', 'tcu 380a loading', 'pre loaded', 'preloaded'],
    moq: 10_000, leadTimeDays: 40, indicativeUsd: 0.74, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)', 'MDSAP', 'UNFPA prequalified'],
    shelfLife: '5 years from date of sterilisation',
    sterilisation: 'Ethylene oxide (EO), single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-TCU380AG',
    name: 'SMB Silver IUD TCu 380Ag (Mini / Normal / Maxi)',
    family: 'IUD',
    aliases: ['silver iud', 'tcu 380ag', '380ag', 'silver', 'ag iud', 'copper silver', 'silver copper t'],
    moq: 5_000, leadTimeDays: 45, indicativeUsd: 1.38, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)', 'Health Canada Licence 97877', 'ANVISA', 'SFDA', 'TFDA', 'MDSAP'],
    shelfLife: '5 years from date of sterilisation',
    sterilisation: 'Ethylene oxide (EO), single use',
    hsCode: '9018.90',
    note: 'Silver core reduces copper fragmentation. Mini size indicated for nulliparous women. Multi-centric trial with AIIMS New Delhi as nodal centre, published by FIGO (UK).',
  },
  {
    sku: 'SMB-TCU380PLUS',
    name: 'SMB TCu 380 Plus (Mini / Normal / Maxi)',
    family: 'IUD',
    aliases: ['380 plus', 'tcu 380 plus', 'plus'],
    moq: 5_000, leadTimeDays: 42, indicativeUsd: 0.88, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)', 'MDSAP'],
    shelfLife: '5 years from date of sterilisation',
    sterilisation: 'Ethylene oxide (EO), single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-CU375',
    name: 'SMB Cu 375',
    family: 'IUD',
    aliases: ['cu 375', 'cu375', '375', 'multiload'],
    moq: 10_000, leadTimeDays: 35, indicativeUsd: 0.58, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)', 'CDSCO', 'MDSAP'],
    shelfLife: '5 years from date of sterilisation',
    sterilisation: 'Ethylene oxide (EO), single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-CU250',
    name: 'SMB Cu 250',
    family: 'IUD',
    aliases: ['cu 250', 'cu250', '250'],
    moq: 10_000, leadTimeDays: 35, indicativeUsd: 0.49, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)', 'CDSCO'],
    shelfLife: '5 years from date of sterilisation',
    sterilisation: 'Ethylene oxide (EO), single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-PPIUD',
    name: 'SMB Post Delivery IUD TCu 380A',
    family: 'IUD',
    aliases: ['ppiud', 'post partum', 'postpartum', 'post delivery', 'post-partum iud'],
    moq: 5_000, leadTimeDays: 45, indicativeUsd: 0.96, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)', 'UNFPA prequalified'],
    shelfLife: '5 years from date of sterilisation',
    sterilisation: 'Ethylene oxide (EO), single use',
    hsCode: '9018.90',
    note: 'Extra-long insertion tube for immediate post-placental insertion.',
  },
  {
    sku: 'SMB-IUD-CUSTOM',
    name: 'Custom Made IUDs',
    family: 'IUD',
    aliases: ['custom', 'private label', 'own brand', 'oem', 'white label', 'custom made'],
    moq: 50_000, leadTimeDays: 90, indicativeUsd: 0, unit: 'piece',
    approvals: ['Subject to design dossier and notified-body review'],
    shelfLife: 'Per agreed specification',
    sterilisation: 'Ethylene oxide (EO), single use',
    hsCode: '9018.90',
    note: 'Private-label and custom geometry programmes require a signed NDA, artwork approval and a design-change assessment.',
  },
  {
    sku: 'SMB-IUD-KIT',
    name: 'IUD Insertion & Removal Kit',
    family: 'IUD Accessories',
    aliases: ['iud kit', 'insertion kit', 'removal kit', 'insertion and removal'],
    moq: 1_000, leadTimeDays: 40, indicativeUsd: 7.9, unit: 'kit',
    approvals: ['Health Canada Licence 112173 (Insertion)', 'Health Canada Licence 112099 (Removal)', 'CE (EU MDR 2017/745)'],
    shelfLife: '5 years',
    sterilisation: 'Supplied sterile or non-sterile as specified',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-PROBE',
    name: 'Probe / Hysterometer — Uterine Sound (SSP CH10 / CH12)',
    family: 'IUD Accessories',
    aliases: ['probe', 'hysterometer', 'uterine sound', 'ch10', 'ch12', 'sound'],
    moq: 2_000, leadTimeDays: 35, indicativeUsd: 1.1, unit: 'piece',
    approvals: ['Health Canada Licence 96894', 'CE (EU MDR 2017/745)', 'MDSAP'],
    shelfLife: '5 years',
    sterilisation: 'EO sterile, single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-RETRIEVER',
    name: 'IUD Thread Retriever',
    family: 'IUD Accessories',
    aliases: ['thread retriever', 'retriever', 'thread hook'],
    moq: 2_000, leadTimeDays: 35, indicativeUsd: 1.25, unit: 'piece',
    approvals: ['Health Canada Licence 96893', 'CE (EU MDR 2017/745)', 'ANVISA', 'MDSAP'],
    shelfLife: '5 years',
    sterilisation: 'EO sterile, single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-TUBAL-RING',
    name: 'SMB Tubal Ring',
    family: 'Surgical',
    aliases: ['tubal ring', 'falope', 'tubal'],
    moq: 5_000, leadTimeDays: 45, indicativeUsd: 1.6, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)', 'CDSCO'],
    shelfLife: '3 years',
    sterilisation: 'EO sterile, single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-AMNIOTIC-HOOK',
    name: 'Amniotic Hook',
    family: 'Surgical',
    aliases: ['amniotic hook', 'amniohook', 'amnio hook', 'membrane perforator'],
    moq: 5_000, leadTimeDays: 30, indicativeUsd: 0.42, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)'],
    shelfLife: '5 years',
    sterilisation: 'EO sterile, single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-DILATOR',
    name: 'Cervical Dilator',
    family: 'Surgical',
    aliases: ['dilator', 'cervical dilator', 'hegar'],
    moq: 2_000, leadTimeDays: 40, indicativeUsd: 2.3, unit: 'set',
    approvals: ['CE (EU MDR 2017/745)'],
    shelfLife: '5 years',
    sterilisation: 'Non-sterile, autoclavable',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-SPECULUM',
    name: 'Speculum',
    family: 'Surgical',
    aliases: ['speculum', 'cusco', 'vaginal speculum'],
    moq: 5_000, leadTimeDays: 30, indicativeUsd: 0.38, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)'],
    shelfLife: '5 years',
    sterilisation: 'EO sterile, single use',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-SYRINGE-2ML',
    name: 'Luer Lock Disposable Syringe 2 ml (with / without needle)',
    family: 'Disposables',
    aliases: ['syringe', 'luer lock', 'luer-lock', '2ml syringe', 'disposable syringe'],
    moq: 100_000, leadTimeDays: 30, indicativeUsd: 0.035, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)', 'CDSCO'],
    shelfLife: '5 years',
    sterilisation: 'EO sterile, single use',
    hsCode: '9018.31',
  },
  {
    sku: 'SMB-CYTOKIT',
    name: 'Cyto Kit (Pap Smear Kit)',
    family: 'Disposables',
    aliases: ['cyto kit', 'cytokit', 'pap smear', 'pap kit', 'smear kit'],
    moq: 2_000, leadTimeDays: 35, indicativeUsd: 1.95, unit: 'kit',
    approvals: ['CE (EU MDR 2017/745)'],
    shelfLife: '3 years',
    sterilisation: 'Supplied non-sterile',
    hsCode: '9018.90',
  },
  {
    sku: 'SMB-COTTON-TAPE',
    name: 'Umbilical Cotton Tape',
    family: 'Disposables',
    aliases: ['cotton tape', 'umbilical tape', 'umbilical'],
    moq: 10_000, leadTimeDays: 25, indicativeUsd: 0.18, unit: 'piece',
    approvals: ['CE (EU MDR 2017/745)'],
    shelfLife: '5 years',
    sterilisation: 'EO sterile, single use',
    hsCode: '5806.10',
  },
  {
    sku: 'SMB-TRAINING-MODEL',
    name: 'Pocket IUD Training Model',
    family: 'Training',
    aliases: ['training model', 'pocket model', 'demo model', 'training'],
    moq: 50, leadTimeDays: 21, indicativeUsd: 24, unit: 'piece',
    approvals: ['Not a medical device — training aid'],
    shelfLife: 'n/a',
    sterilisation: 'n/a',
    hsCode: '9023.00',
  },
];

/* ── company facts used in replies ────────────────────────────────────────── */

export const COMPANY = {
  legalName: 'SMB Corporation of India',
  shortName: 'SMB',
  founded: 'over four decades in women’s healthcare manufacturing',
  markets: '148+ countries across five continents',
  users: '70 million satisfied users worldwide',
  plants: ['Jogeshwari East, Mumbai', 'Umbergaon, Gujarat'],
  cleanroom: 'Class 10,000 clean-room, moulding through assembly',
  certifications: [
    'ISO 13485:2016',
    'ISO 14001:2015',
    'MDSAP',
    'BGMP (ANVISA)',
    'CE — EU MDR 2017/745, Class Is',
    'UNFPA prequalified',
  ],
  regulators: ['ANVISA', 'CDSCO', 'COFEPRIS', 'European Union', 'Health Canada', 'SFDA', 'TFDA', 'UNFPA', 'USAID'],
  testLabs: ['FHI 360', 'TÜV SÜD', 'SGS', 'Intertek'],
  email: 'sales@smbcorpn.com',
  phone: '+91 22 4003 3099',
  whatsapp: '+91 98191 69632',
  address: 'Prem Industrial Estate, Subhash Road, Jogeshwari East, Mumbai 400 060, India',
  website: 'https://www.smbcorpn.com',
  incoterms: ['FOB Nhava Sheva', 'CIF', 'CFR', 'EXW Mumbai'],
  paymentTerms: ['100% irrevocable LC at sight', '30% advance / 70% against BL copy', 'TT in advance'],
};

/** Market-specific routing notes the agent uses when a country is detected. */
export const MARKET_NOTES: Record<string, { bloc: string; note: string; dossier: string }> = {
  BR: { bloc: 'LATAM', note: 'ANVISA registration via local holder required.', dossier: 'BGMP certificate + technical dossier in Portuguese' },
  MX: { bloc: 'LATAM', note: 'COFEPRIS sanitary registration required; local representative mandatory.', dossier: 'CoFS + Spanish IFU' },
  CA: { bloc: 'North America', note: 'Health Canada device licences already in force for TCu 380A / 380Ag / probe / retriever / kits.', dossier: 'Licence copies available on request' },
  SA: { bloc: 'GCC', note: 'SFDA MDMA listing via authorised representative.', dossier: 'CE certificate + ISO 13485 + Free Sale Certificate' },
  AE: { bloc: 'GCC', note: 'MoHAP registration; Arabic labelling required.', dossier: 'CE + FSC legalised by UAE embassy' },
  NG: { bloc: 'Africa', note: 'NAFDAC registration; UNFPA prequalification accelerates tender eligibility.', dossier: 'FSC + CE + GMP' },
  KE: { bloc: 'Africa', note: 'PPB registration; KEBS PVoC inspection on shipment.', dossier: 'FSC + CE + PVoC application' },
  ET: { bloc: 'Africa', note: 'EFDA registration; most volume flows through federal/donor tenders.', dossier: 'FSC + GMP + CE' },
  EG: { bloc: 'MENA', note: 'EDA registration via local agent.', dossier: 'CE + FSC legalised' },
  PT: { bloc: 'EU', note: 'EU MDR Class Is — CE marking sufficient, Infarmed notification by distributor.', dossier: 'DoC + CE certificate + UDI data' },
  ES: { bloc: 'EU', note: 'EU MDR Class Is — AEMPS distributor notification.', dossier: 'DoC + CE certificate + UDI data' },
  FR: { bloc: 'EU', note: 'EU MDR Class Is — ANSM distributor declaration.', dossier: 'DoC + CE certificate + UDI data' },
  UA: { bloc: 'Europe (non-EU)', note: 'Technical regulation conformity via local authorised representative.', dossier: 'CE + ISO 13485 + Ukrainian IFU' },
  VN: { bloc: 'APAC', note: 'Class B/C classification dossier with MoH Vietnam.', dossier: 'CFS + ISO 13485 + CSDT' },
  ID: { bloc: 'APAC', note: 'Kemenkes AKL registration via local licence holder.', dossier: 'CFS + ISO 13485 + Indonesian IFU' },
  PH: { bloc: 'APAC', note: 'FDA Philippines CPR; DOH family-planning tenders are the main channel.', dossier: 'CFS + ISO 13485' },
  IN: { bloc: 'Domestic', note: 'CDSCO licensed; supply to state family-welfare programmes and private trade.', dossier: 'CDSCO licence + test reports' },
};

export const DEFAULT_MARKET_NOTE = {
  bloc: 'Export',
  note: 'Country registration pathway to be confirmed with the regulatory desk.',
  dossier: 'CE certificate, ISO 13485:2016, Free Sale Certificate',
};

export function findProducts(text: string): ProductFact[] {
  const hay = text.toLowerCase();
  const hits = CATALOGUE.filter(
    (p) => p.aliases.some((a) => hay.includes(a)) || hay.includes(p.name.toLowerCase()),
  );
  // Generic "IUD" mention with no specific model → lead with the flagship.
  if (!hits.length && /\biud\b|intrauterine|contracept/i.test(text)) {
    return [CATALOGUE[0], CATALOGUE[2]];
  }
  return hits.slice(0, 4);
}

export function productBySku(sku: string): ProductFact | undefined {
  return CATALOGUE.find((p) => p.sku === sku);
}
