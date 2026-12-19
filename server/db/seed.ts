/**
 * Demo dataset for SMB Connect.
 *
 * Everything here is SYNTHETIC. Company names, contacts and figures are
 * invented for demonstration; the product catalogue, certifications and
 * regulatory approvals reflect SMB Corporation of India's public information.
 */

import { db, insert, transaction } from './index.ts';
import { hashPassword } from '../lib/auth.ts';
import { uid } from '../lib/ids.ts';
import { daysAgo, hoursAgo, iso, minutesAgo, dayKey } from '../lib/time.ts';
import { CATALOGUE } from '../ai/knowledge.ts';
import { SEQUENCES } from '../ai/salesAgent.ts';

/* Deterministic PRNG so every demo run looks identical. */
let seedState = 20260218;
const rnd = () => ((seedState = (seedState * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const pick = <T>(arr: T[]): T => arr[Math.floor(rnd() * arr.length)];
const int = (min: number, max: number) => Math.floor(min + rnd() * (max - min + 1));

const DEMO_PASSWORD = 'smb2026';

export function seed(): void {
  // accounts.owner_id → users.id and users.account_id → accounts.id form a cycle,
  // so foreign keys are suspended for the wipe and restored immediately after.
  db.exec('PRAGMA foreign_keys = OFF');
  transaction(() => {
    for (const t of [
      'automation_runs', 'automations', 'templates', 'audit_log', 'metrics_daily',
      'documents', 'orders', 'messages', 'activities', 'tickets', 'leads',
      'contacts', 'users', 'accounts', 'products', 'settings',
    ]) db.exec(`DELETE FROM ${t}`);
    db.exec('PRAGMA foreign_keys = ON');

    /* ── products ──────────────────────────────────────────────────────── */
    for (const p of CATALOGUE) {
      insert('products', {
        id: uid('prd'), sku: p.sku, name: p.name, family: p.family,
        description: p.note ?? null, unit: p.unit, moq: p.moq,
        lead_time_days: p.leadTimeDays, list_price_usd: p.indicativeUsd,
        shelf_life: p.shelfLife, sterilisation: p.sterilisation,
        approvals: JSON.stringify(p.approvals), hs_code: p.hsCode, active: 1,
      });
    }

    /* ── accounts ──────────────────────────────────────────────────────── */
    const accountSeed: Array<[string, string, string, string, string, string, string, string, number, number, number]> = [
      // name, type, country, code, region, city, tier, registration, credit, ltv, health
      ['Medisul Distribuidora Ltda', 'distributor', 'Brazil', 'BR', 'LATAM', 'São Paulo', 'key', 'Registered — ANVISA 80146170123', 250000, 1840000, 88],
      ['Grupo Farmacéutico Delta', 'distributor', 'Mexico', 'MX', 'LATAM', 'Guadalajara', 'growth', 'Dossier submitted — COFEPRIS', 90000, 410000, 72],
      ['Northgate Medical Supply Inc.', 'distributor', 'Canada', 'CA', 'North America', 'Mississauga', 'key', 'Registered — Health Canada 95711 / 97877', 300000, 2260000, 91],
      ['Al Rasheed Medical Est.', 'distributor', 'Saudi Arabia', 'SA', 'GCC', 'Riyadh', 'growth', 'Dossier submitted — SFDA MDMA', 120000, 530000, 70],
      ['Gulf Crescent Healthcare LLC', 'distributor', 'United Arab Emirates', 'AE', 'GCC', 'Dubai', 'standard', 'Not started — MoHAP', 60000, 118000, 58],
      ['Lagos Health Partners Ltd', 'distributor', 'Nigeria', 'NG', 'Africa', 'Lagos', 'growth', 'Registered — NAFDAC A4-9921', 80000, 620000, 76],
      ['Rift Valley Medical Supplies', 'distributor', 'Kenya', 'KE', 'Africa', 'Nairobi', 'standard', 'Dossier submitted — PPB', 45000, 205000, 64],
      ['Federal Ministry of Health — Family Health', 'ministry', 'Ethiopia', 'ET', 'Africa', 'Addis Ababa', 'key', 'Registered — EFDA', 0, 1320000, 83],
      ['Nile Pharma Trading', 'distributor', 'Egypt', 'EG', 'MENA', 'Cairo', 'watch', 'Registered — EDA (renewal due)', 30000, 96000, 41],
      ['Clínica Saúde Distribuição', 'distributor', 'Portugal', 'PT', 'EU', 'Lisbon', 'standard', 'CE — Infarmed notified', 70000, 288000, 79],
      ['Iberia Gynaecology Supplies SL', 'distributor', 'Spain', 'ES', 'EU', 'Barcelona', 'growth', 'CE — AEMPS notified', 110000, 470000, 81],
      ['Kyiv Medical Import LLC', 'distributor', 'Ukraine', 'UA', 'Europe (non-EU)', 'Kyiv', 'standard', 'Registered — technical regulation', 40000, 174000, 69],
      ['Mekong Health Distribution JSC', 'distributor', 'Vietnam', 'VN', 'APAC', 'Hanoi', 'growth', 'Dossier submitted — MoH Class B', 75000, 232000, 66],
      ['PT Nusantara Medika', 'distributor', 'Indonesia', 'ID', 'APAC', 'Jakarta', 'standard', 'Not started — Kemenkes AKL', 50000, 84000, 52],
      ['Pacific Care Supplies Corp.', 'distributor', 'Philippines', 'PH', 'APAC', 'Manila', 'growth', 'Registered — FDA CPR', 65000, 356000, 74],
      ['UNFPA Procurement Services Branch', 'ngo', 'Denmark', 'DK', 'Donor', 'Copenhagen', 'key', 'UNFPA prequalified supplier', 0, 2980000, 94],
      ['Marie Stopes Regional Office', 'ngo', 'Kenya', 'KE', 'Africa', 'Nairobi', 'growth', 'Donor-funded programme', 0, 640000, 80],
      ['Sanjeevani Hospitals Pvt Ltd', 'hospital', 'India', 'IN', 'Domestic', 'Pune', 'standard', 'CDSCO licensed supply', 25000, 142000, 77],
      ['Saint Mary Teaching Hospital', 'hospital', 'Nigeria', 'NG', 'Africa', 'Ibadan', 'standard', 'Supplied via Lagos Health Partners', 15000, 48000, 68],
    ];

    /* ── users ─────────────────────────────────────────────────────────── */
    const staff: Array<[string, string, string, string, string, string]> = [
      // name, email, role, title, territory, initials
      ['Girish R. Shah', 'girish.shah@smbcorpn.com', 'admin', 'Chief Executive Officer', 'Global', 'GS'],
      ['Anita Deshpande', 'anita.deshpande@smbcorpn.com', 'manager', 'Head of Export Sales', 'Global', 'AD'],
      ['Rohan Mehta', 'rohan.mehta@smbcorpn.com', 'agent', 'Export Executive — LATAM & North America', 'LATAM', 'RM'],
      ['Fatima Qureshi', 'fatima.qureshi@smbcorpn.com', 'agent', 'Export Executive — MENA & GCC', 'GCC', 'FQ'],
      ['Samuel Okonkwo', 'samuel.okonkwo@smbcorpn.com', 'agent', 'Export Executive — Africa & Donor Accounts', 'Africa', 'SO'],
      ['Priya Nair', 'priya.nair@smbcorpn.com', 'agent', 'Export Executive — APAC & Europe', 'APAC', 'PN'],
      ['Dr. Kavita Rao', 'kavita.rao@smbcorpn.com', 'manager', 'Head of Quality Assurance', 'Global', 'KR'],
      ['Vikram Patil', 'vikram.patil@smbcorpn.com', 'agent', 'Regulatory Affairs Lead', 'Global', 'VP'],
    ];

    const userIds: Record<string, string> = {};
    const accountIds: Record<string, string> = {};

    for (const [name, email, role, title, territory, initials] of staff) {
      const id = uid('usr');
      userIds[email] = id;
      insert('users', {
        id, email, password_hash: hashPassword(DEMO_PASSWORD), name, role, title,
        phone: '+91 22 4003 3099', initials, territory,
        languages: JSON.stringify(['English', 'Hindi']),
        active: 1, last_login_at: iso(hoursAgo(int(1, 20))), created_at: iso(daysAgo(900)),
      });
    }
    const agents = ['rohan.mehta@smbcorpn.com', 'fatima.qureshi@smbcorpn.com', 'samuel.okonkwo@smbcorpn.com', 'priya.nair@smbcorpn.com'];
    const ownerFor = (region: string) =>
      userIds[
        region === 'LATAM' || region === 'North America' ? agents[0]
          : region === 'GCC' || region === 'MENA' ? agents[1]
            : region === 'Africa' || region === 'Donor' ? agents[2]
              : agents[3]
      ];

    for (const [name, type, country, code, region, city, tier, registration, credit, ltv, health] of accountSeed) {
      const id = uid('acc');
      accountIds[name] = id;
      insert('accounts', {
        id, name, type, country, country_code: code, region, city, tier,
        currency: 'USD', registration_status: registration,
        registration_note: null, owner_id: ownerFor(region),
        website: `https://www.${name.toLowerCase().replace(/[^a-z]+/g, '').slice(0, 14)}.com`,
        phone: `+${int(1, 99)} ${int(100, 999)} ${int(1000, 9999)}`,
        email: `procurement@${name.toLowerCase().replace(/[^a-z]+/g, '').slice(0, 14)}.com`,
        incoterm: pick(['FOB Nhava Sheva', 'CIF', 'CFR']),
        payment_terms: pick(['100% irrevocable LC at sight', '30% advance / 70% against BL copy', 'TT in advance']),
        credit_limit_usd: credit, lifetime_value_usd: ltv, health,
        onboarded_at: iso(daysAgo(int(200, 2400))), created_at: iso(daysAgo(int(200, 2400))),
      });
    }

    /* Portal logins for three partners. */
    const portalUsers: Array<[string, string, string, string]> = [
      ['Luciana Moreira', 'luciana@medisul.com.br', 'Medisul Distribuidora Ltda', 'Procurement Director'],
      ['Daniel Osei', 'd.osei@lagoshealth.ng', 'Lagos Health Partners Ltd', 'Managing Director'],
      ['Mariam Haddad', 'm.haddad@alrasheedmed.sa', 'Al Rasheed Medical Est.', 'Head of Supply Chain'],
    ];
    for (const [name, email, account, title] of portalUsers) {
      insert('users', {
        id: uid('usr'), email, password_hash: hashPassword(DEMO_PASSWORD), name,
        role: 'client', title, initials: name.split(' ').map((p) => p[0]).join(''),
        account_id: accountIds[account], territory: null,
        languages: JSON.stringify(['English']), active: 1,
        last_login_at: iso(hoursAgo(int(2, 60))), created_at: iso(daysAgo(int(100, 700))),
      });
    }

    /* ── contacts ──────────────────────────────────────────────────────── */
    const contactNames = [
      'Luciana Moreira', 'Carlos Peña', 'Emily Trudeau', 'Mariam Haddad', 'Omar Al Zaabi',
      'Daniel Osei', 'Grace Wanjiru', 'Tesfaye Bekele', 'Yasmin Farouk', 'Joana Ribeiro',
      'Alejandro Ferrer', 'Oleksandr Boyko', 'Nguyen Thi Lan', 'Budi Santoso', 'Maria Santos',
      'Henrik Lund', 'Peter Mwangi', 'Dr. Shalini Gupta', 'Dr. Adeola Bello',
    ];
    /** Second contacts: the signer or the clinical voice behind the buyer. */
    const SECOND_CONTACTS = [
      { name: 'Renata Alves', title: 'Chief Financial Officer' },
      { name: 'Dr. Samuel Okonkwo', title: 'Clinical Lead, Family Planning' },
      { name: 'Priya Venkatesan', title: 'Quality Assurance Manager' },
      { name: 'Hassan Al Mansouri', title: 'General Manager' },
      { name: 'Dr. Elena Petrova', title: 'Medical Affairs Director' },
      { name: 'Kwame Asante', title: 'Logistics Manager' },
      { name: 'Sofia Marchetti', title: 'Regulatory Affairs Lead' },
    ];
    const titles = ['Procurement Director', 'Managing Director', 'Head of Supply Chain', 'Regulatory Affairs Manager', 'Category Buyer', 'Medical Director', 'Programme Officer'];
    const contactIds: string[] = [];
    accountSeed.forEach(([name, , country], i) => {
      const id = uid('cnt');
      contactIds.push(id);
      insert('contacts', {
        id, account_id: accountIds[name], name: contactNames[i] ?? `Contact ${i}`,
        title: titles[i % titles.length],
        email: `${(contactNames[i] ?? 'contact').toLowerCase().split(' ').pop()}@${name.toLowerCase().replace(/[^a-z]+/g, '').slice(0, 14)}.com`,
        phone: `+${int(1, 99)} ${int(100, 999)} ${int(10000, 99999)}`,
        whatsapp: `+${int(1, 99)}${int(100000000, 999999999)}`,
        country, language: 'English', is_primary: 1, opt_in: 1, created_at: iso(daysAgo(int(60, 900))),
      });

      // Real accounts are rarely one person deep. Roughly half have a second
      // contact mapped — usually the one who signs, or the clinical lead —
      // which is what makes the "single-threaded" risk flag mean something
      // when it does fire.
      if (int(0, 99) < 55) {
        const second = SECOND_CONTACTS[i % SECOND_CONTACTS.length];
        insert('contacts', {
          id: uid('cnt'), account_id: accountIds[name], name: second.name, title: second.title,
          email: `${second.name.toLowerCase().split(' ').pop()}@${name.toLowerCase().replace(/[^a-z]+/g, '').slice(0, 14)}.com`,
          phone: `+${int(1, 99)} ${int(100, 999)} ${int(10000, 99999)}`,
          whatsapp: null,
          country, language: 'English', is_primary: 0, opt_in: 1, created_at: iso(daysAgo(int(20, 400))),
        });
      }
    });

    /* ── leads / deals ─────────────────────────────────────────────────── */
    interface LeadSpec {
      company: string | null; account?: string; contact: string; title: string;
      country: string; region: string; buyerType: string; channel: string;
      stage: string; subject: string; requirement: string; products: string[];
      quantity: number | null; valueUsd: number; ageDays: number; lastDays: number;
      firstRespMins: number | null; aiHandled?: boolean; escalated?: boolean;
      intent?: string; tags?: string[]; inbound?: string[]; status?: string;
      lostReason?: string; priority?: string; nextAction?: string | null; nextInDays?: number | null;
    }

    const leadSpecs: LeadSpec[] = [
      {
        company: 'Medisul Distribuidora Ltda', account: 'Medisul Distribuidora Ltda',
        contact: 'Luciana Moreira', title: 'Procurement Director', country: 'Brazil', region: 'LATAM',
        buyerType: 'distributor', channel: 'whatsapp', stage: 'negotiation',
        subject: 'Annual contract 2026 — TCu 380A + Silver IUD',
        requirement: 'We want to fix the annual volume for 2026: 1,200,000 pcs TCu 380A and 150,000 pcs Silver IUD TCu 380Ag. Need your best CIF Santos price and a 12-month price hold.',
        products: ['SMB-TCU380A', 'SMB-TCU380AG'], quantity: 1_350_000, valueUsd: 948_000,
        ageDays: 34, lastDays: 1, firstRespMins: 12, intent: 'price_enquiry', tags: ['annual-contract', 'key-account'],
        inbound: [
          'Bom dia Rohan, we want to fix the annual volume for 2026: 1,200,000 pcs TCu 380A and 150,000 pcs Silver IUD. Please send your best CIF Santos price with a 12-month price hold.',
          'Our board is comparing with another supplier who quoted lower on the 380A. Your quality is not in question but the price difference is significant. Can you improve?',
          'Understood on the price. Send the revised proforma and we will put it to the board on Thursday.',
        ],
        nextAction: 'Board presentation — revised proforma', nextInDays: 2, priority: 'high',
      },
      {
        company: 'Northgate Medical Supply Inc.', account: 'Northgate Medical Supply Inc.',
        contact: 'Emily Trudeau', title: 'Head of Supply Chain', country: 'Canada', region: 'North America',
        buyerType: 'distributor', channel: 'email', stage: 'quotation',
        subject: 'Q1 restock — insertion kits and probes',
        requirement: 'Restock for Q1: 20,000 IUD insertion kits, 30,000 probes CH10. Confirm lead time and licence numbers for the customs file.',
        products: ['SMB-IUD-KIT', 'SMB-PROBE'], quantity: 50_000, valueUsd: 191_000,
        ageDays: 11, lastDays: 2, firstRespMins: 24, intent: 'price_enquiry', tags: ['repeat-order'],
        inbound: ['Hi Rohan, restock for Q1 please: 20,000 IUD insertion kits and 30,000 probes CH10. Confirm lead time and the Health Canada licence numbers for our customs file.'],
        nextAction: 'Chase proforma acceptance', nextInDays: 1, priority: 'high',
      },
      {
        company: 'Federal Ministry of Health — Family Health', account: 'Federal Ministry of Health — Family Health',
        contact: 'Tesfaye Bekele', title: 'Programme Officer', country: 'Ethiopia', region: 'Africa',
        buyerType: 'ministry', channel: 'email', stage: 'registration',
        subject: 'ITB-EFMOH-2026-014 — IUD supply, Lot 2',
        requirement: 'Invitation to bid for 2,400,000 IUDs over 24 months, Lot 2. Closing 14 February. Bid security 2%. UNFPA prequalification accepted in lieu of local testing.',
        products: ['SMB-TCU380A'], quantity: 2_400_000, valueUsd: 1_488_000,
        ageDays: 21, lastDays: 3, firstRespMins: 38, escalated: true, intent: 'tender', tags: ['tender', 'donor-funded'],
        inbound: ['Dear Sir/Madam, please find attached ITB-EFMOH-2026-014 for the supply of 2,400,000 IUDs over 24 months (Lot 2). Closing date 14 February. Bid security of 2% required.'],
        nextAction: 'Submit bid pack', nextInDays: 5, priority: 'high',
      },
      {
        company: 'UNFPA Procurement Services Branch', account: 'UNFPA Procurement Services Branch',
        contact: 'Henrik Lund', title: 'Category Buyer', country: 'Denmark', region: 'Donor',
        buyerType: 'ngo', channel: 'email', stage: 'negotiation',
        subject: 'LTA renewal — copper IUD, 2026–2028',
        requirement: 'Long-term agreement renewal for copper-bearing IUDs. Need confirmation of annual capacity, two-plant redundancy and the current prequalification status.',
        products: ['SMB-TCU380A', 'SMB-PPIUD'], quantity: 4_000_000, valueUsd: 2_320_000,
        ageDays: 47, lastDays: 4, firstRespMins: 16, intent: 'tender', tags: ['LTA', 'donor-funded', 'strategic'],
        inbound: ['Please confirm annual capacity, plant redundancy and current prequalification status for the LTA renewal covering 2026–2028.'],
        nextAction: 'Capacity statement + plant audit dates', nextInDays: 3, priority: 'high',
      },
      {
        company: 'Gulf Crescent Healthcare LLC', account: 'Gulf Crescent Healthcare LLC',
        contact: 'Omar Al Zaabi', title: 'Managing Director', country: 'United Arab Emirates', region: 'GCC',
        buyerType: 'distributor', channel: 'whatsapp', stage: 'sample',
        subject: 'Sample set — Silver IUD mini for private clinics',
        requirement: 'Please send samples of the Silver IUD in Mini size. Our private clinic group wants to evaluate before committing to volume.',
        products: ['SMB-TCU380AG'], quantity: 25_000, valueUsd: 34_500,
        ageDays: 26, lastDays: 19, firstRespMins: 8, aiHandled: true, intent: 'sample_request', tags: ['private-trade'],
        inbound: ['Hello, please send samples of the Silver IUD Mini size. Our clinic group wants to evaluate before committing to volume.'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Mekong Health Distribution JSC', account: 'Mekong Health Distribution JSC',
        contact: 'Nguyen Thi Lan', title: 'Regulatory Affairs Manager', country: 'Vietnam', region: 'APAC',
        buyerType: 'distributor', channel: 'email', stage: 'registration',
        subject: 'CSDT dossier for Class B registration',
        requirement: 'We need the CSDT dossier, ISO 13485 certificate and CFS legalised for the Vietnam MoH submission. Who holds the registration?',
        products: ['SMB-TCU380A', 'SMB-CU375'], quantity: 300_000, valueUsd: 186_000,
        ageDays: 58, lastDays: 6, firstRespMins: 52, intent: 'registration_docs', tags: ['registration'],
        inbound: ['We need the CSDT dossier, ISO 13485 certificate and CFS legalised for the Vietnam MoH submission. Please confirm who will hold the registration.'],
        nextAction: 'RA call on dossier scope', nextInDays: 2,
      },
      {
        company: 'Iberia Gynaecology Supplies SL', account: 'Iberia Gynaecology Supplies SL',
        contact: 'Alejandro Ferrer', title: 'Procurement Director', country: 'Spain', region: 'EU',
        buyerType: 'distributor', channel: 'webform', stage: 'quotation',
        subject: 'Proforma — TCu 380 Plus, three sizes',
        requirement: 'Estimados, necesitamos cotización para 180,000 unidades de TCu 380 Plus en tres tallas, CIF Barcelona.',
        products: ['SMB-TCU380PLUS'], quantity: 180_000, valueUsd: 158_400,
        ageDays: 16, lastDays: 5, firstRespMins: 21, aiHandled: true, intent: 'price_enquiry', tags: ['eu-mdr'],
        inbound: ['Estimados, necesitamos cotización para 180,000 unidades de TCu 380 Plus en tres tallas, CIF Barcelona. Gracias.'],
        nextAction: 'Follow up on proforma', nextInDays: 3,
      },
      {
        company: 'Lagos Health Partners Ltd', account: 'Lagos Health Partners Ltd',
        contact: 'Daniel Osei', title: 'Managing Director', country: 'Nigeria', region: 'Africa',
        buyerType: 'distributor', channel: 'whatsapp', stage: 'won',
        subject: 'Reorder — 400,000 TCu 380A',
        requirement: 'Reorder confirmed, 400,000 pcs TCu 380A, same terms as last shipment. LC opening this week.',
        products: ['SMB-TCU380A'], quantity: 400_000, valueUsd: 248_000,
        ageDays: 29, lastDays: 7, firstRespMins: 6, intent: 'order_status', tags: ['repeat-order'], status: 'won',
        inbound: ['Reorder confirmed — 400,000 pcs TCu 380A on the same terms as the last shipment. LC opening this week.'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Rift Valley Medical Supplies', account: 'Rift Valley Medical Supplies',
        contact: 'Grace Wanjiru', title: 'Category Buyer', country: 'Kenya', region: 'Africa',
        buyerType: 'distributor', channel: 'whatsapp', stage: 'qualified',
        subject: 'Pricing for tubal rings and amniotic hooks',
        requirement: 'Need prices for 20,000 tubal rings and 50,000 amniotic hooks. Also PVoC requirement — can you support KEBS inspection?',
        products: ['SMB-TUBAL-RING', 'SMB-AMNIOTIC-HOOK'], quantity: 70_000, valueUsd: 53_000,
        ageDays: 9, lastDays: 2, firstRespMins: 11, aiHandled: true, intent: 'price_enquiry', tags: [],
        inbound: ['Need prices for 20,000 tubal rings and 50,000 amniotic hooks. Also, can you support the KEBS PVoC inspection?'],
        nextAction: 'Send PVoC guidance note', nextInDays: 1,
      },
      {
        company: 'Clínica Saúde Distribuição', account: 'Clínica Saúde Distribuição',
        contact: 'Joana Ribeiro', title: 'Regulatory Affairs Manager', country: 'Portugal', region: 'EU',
        buyerType: 'distributor', channel: 'email', stage: 'sample',
        subject: 'UDI data and DoC for Infarmed notification',
        requirement: 'Preciso da Declaração de Conformidade e dos dados UDI para a notificação junto do Infarmed.',
        products: ['SMB-TCU380AG'], quantity: 60_000, valueUsd: 82_800,
        ageDays: 19, lastDays: 11, firstRespMins: 33, intent: 'registration_docs', tags: ['eu-mdr'],
        inbound: ['Preciso da Declaração de Conformidade e dos dados UDI para a notificação junto do Infarmed. Obrigada.'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Al Rasheed Medical Est.', account: 'Al Rasheed Medical Est.',
        contact: 'Mariam Haddad', title: 'Head of Supply Chain', country: 'Saudi Arabia', region: 'GCC',
        buyerType: 'distributor', channel: 'portal', stage: 'quotation',
        subject: 'SFDA listing + first container',
        requirement: 'SFDA MDMA listing is in progress with our RA consultant. We want to place the first container order now so stock arrives on approval.',
        products: ['SMB-TCU380A', 'SMB-IUD-KIT'], quantity: 500_000, valueUsd: 348_000,
        ageDays: 23, lastDays: 3, firstRespMins: 19, intent: 'price_enquiry', tags: ['registration', 'gcc'],
        inbound: ['SFDA MDMA listing is in progress with our RA consultant. We want to place the first container order now so stock arrives on approval.'],
        nextAction: 'Confirm production slot', nextInDays: 2, priority: 'high',
      },
      {
        company: 'Grupo Farmacéutico Delta', account: 'Grupo Farmacéutico Delta',
        contact: 'Carlos Peña', title: 'Procurement Director', country: 'Mexico', region: 'LATAM',
        buyerType: 'distributor', channel: 'email', stage: 'registration',
        subject: 'COFEPRIS submission — missing documents',
        requirement: 'COFEPRIS has asked for the Spanish IFU and the Certificate of Free Sale legalised. Submission is on hold until we receive them.',
        products: ['SMB-TCU380A'], quantity: 600_000, valueUsd: 372_000,
        ageDays: 74, lastDays: 24, firstRespMins: 61, intent: 'registration_docs', tags: ['registration', 'stalled'],
        inbound: ['COFEPRIS has asked for the Spanish IFU and a legalised Certificate of Free Sale. Our submission is on hold until we receive them.'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Marie Stopes Regional Office', account: 'Marie Stopes Regional Office',
        contact: 'Peter Mwangi', title: 'Programme Officer', country: 'Kenya', region: 'Africa',
        buyerType: 'ngo', channel: 'email', stage: 'qualified',
        subject: 'PPIUD programme — 180,000 units',
        requirement: 'Scaling our postpartum IUD programme. Need 180,000 post-delivery IUDs with the long insertion tube, plus provider training support.',
        products: ['SMB-PPIUD', 'SMB-TRAINING-MODEL'], quantity: 180_000, valueUsd: 177_000,
        ageDays: 13, lastDays: 4, firstRespMins: 27, intent: 'price_enquiry', tags: ['donor-funded', 'training'],
        inbound: ['We are scaling our postpartum IUD programme and need 180,000 post-delivery IUDs with the long insertion tube, plus provider training support.'],
        nextAction: 'Training proposal', nextInDays: 4,
      },
      {
        company: 'Kyiv Medical Import LLC', account: 'Kyiv Medical Import LLC',
        contact: 'Oleksandr Boyko', title: 'Managing Director', country: 'Ukraine', region: 'Europe (non-EU)',
        buyerType: 'distributor', channel: 'whatsapp', stage: 'sample',
        subject: 'Silver IUD evaluation',
        requirement: 'Samples received and our clinicians are impressed with the Mini size. Discussing first order quantity internally.',
        products: ['SMB-TCU380AG'], quantity: 40_000, valueUsd: 55_200,
        ageDays: 31, lastDays: 8, firstRespMins: 14, intent: 'sample_request', tags: [],
        inbound: ['Samples received. Our clinicians are impressed with the Mini size. We are discussing the first order quantity internally.'],
        nextAction: 'Call on first order quantity', nextInDays: 2,
      },
      {
        company: 'PT Nusantara Medika', account: 'PT Nusantara Medika',
        contact: 'Budi Santoso', title: 'Category Buyer', country: 'Indonesia', region: 'APAC',
        buyerType: 'distributor', channel: 'webform', stage: 'new',
        subject: 'Distribution enquiry — Indonesia',
        requirement: 'We are a medical device importer in Jakarta interested in distributing your IUD range. Please share partner terms.',
        products: ['SMB-TCU380A'], quantity: null, valueUsd: 60_000,
        ageDays: 0, lastDays: 0, firstRespMins: 4, aiHandled: true, intent: 'distributor_application', tags: ['new-market'],
        inbound: ['We are a medical device importer in Jakarta interested in distributing your IUD range. Please share your partner terms.'],
        nextAction: 'Send partner questionnaire', nextInDays: 1,
      },
      {
        company: 'Pacific Care Supplies Corp.', account: 'Pacific Care Supplies Corp.',
        contact: 'Maria Santos', title: 'Procurement Director', country: 'Philippines', region: 'APAC',
        buyerType: 'distributor', channel: 'email', stage: 'quotation',
        subject: 'DOH family planning tender — pre-bid pricing',
        requirement: 'DOH tender expected next month. Need indicative pricing for 800,000 units so we can build the bid.',
        products: ['SMB-TCU380A'], quantity: 800_000, valueUsd: 496_000,
        ageDays: 18, lastDays: 2, firstRespMins: 29, intent: 'tender', tags: ['tender'],
        inbound: ['The DOH tender is expected next month. We need indicative pricing for 800,000 units so we can build the bid.'],
        nextAction: 'Pre-bid pricing memo', nextInDays: 2, priority: 'high',
      },
      {
        company: 'Nile Pharma Trading', account: 'Nile Pharma Trading',
        contact: 'Yasmin Farouk', title: 'Category Buyer', country: 'Egypt', region: 'MENA',
        buyerType: 'distributor', channel: 'whatsapp', stage: 'lost',
        subject: 'Cu 375 enquiry',
        requirement: 'Needed 100,000 Cu 375. Went with a local supplier on price.',
        products: ['SMB-CU375'], quantity: 100_000, valueUsd: 58_000,
        ageDays: 64, lastDays: 40, firstRespMins: 180, intent: 'price_enquiry', tags: [],
        status: 'lost', lostReason: 'Price — local competitor 14% lower, buyer did not value approvals',
        inbound: ['We need 100,000 Cu 375. Another supplier is cheaper, can you match?'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Sanjeevani Hospitals Pvt Ltd', account: 'Sanjeevani Hospitals Pvt Ltd',
        contact: 'Dr. Shalini Gupta', title: 'Medical Director', country: 'India', region: 'Domestic',
        buyerType: 'hospital', channel: 'phone', stage: 'won',
        subject: 'Annual hospital supply — IUD kits',
        requirement: 'Annual supply for our six units: 8,000 IUD insertion kits and 12,000 TCu 380A.',
        products: ['SMB-IUD-KIT', 'SMB-TCU380A'], quantity: 20_000, valueUsd: 70_600,
        ageDays: 41, lastDays: 12, firstRespMins: 9, intent: 'price_enquiry', tags: ['domestic'], status: 'won',
        inbound: ['Annual supply for our six units: 8,000 IUD insertion kits and 12,000 TCu 380A.'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Saint Mary Teaching Hospital', account: 'Saint Mary Teaching Hospital',
        contact: 'Dr. Adeola Bello', title: 'Medical Director', country: 'Nigeria', region: 'Africa',
        buyerType: 'hospital', channel: 'whatsapp', stage: 'new',
        subject: 'Packaging damaged on last consignment',
        requirement: 'Three pouches in the last consignment arrived with torn packaging, batch IUD-25-0914. Please advise urgently.',
        products: ['SMB-TCU380A'], quantity: null, valueUsd: 0,
        ageDays: 0, lastDays: 0, firstRespMins: 7, escalated: true, intent: 'complaint', tags: ['complaint', 'qms'],
        inbound: ['Three pouches in the last consignment arrived with torn packaging, batch IUD-25-0914. Please advise urgently.'],
        nextAction: 'QA investigation', nextInDays: 1, priority: 'high',
      },
      {
        company: 'Andes Salud Importaciones', contact: 'Rosa Jiménez', title: 'Category Buyer',
        country: 'Peru', region: 'LATAM', buyerType: 'distributor', channel: 'webform', stage: 'new',
        subject: 'Price list request',
        requirement: 'Please send your full price list and catalogue for IUDs and accessories.',
        products: [], quantity: null, valueUsd: 25_000,
        ageDays: 0, lastDays: 0, firstRespMins: 3, aiHandled: true, intent: 'general', tags: ['new-market'],
        inbound: ['Please send your full price list and catalogue for IUDs and accessories.'],
        nextAction: 'Qualify requirement', nextInDays: 2,
      },
      {
        company: 'Dhaka Medical Imports', contact: 'Rafiq Hossain', title: 'Managing Director',
        country: 'Bangladesh', region: 'APAC', buyerType: 'distributor', channel: 'whatsapp', stage: 'qualified',
        subject: 'Syringe enquiry — 2 ml Luer lock',
        requirement: 'Need 2,000,000 pcs of the 2ml Luer lock syringe with needle. What is your best FOB price and lead time?',
        products: ['SMB-SYRINGE-2ML'], quantity: 2_000_000, valueUsd: 70_000,
        ageDays: 5, lastDays: 1, firstRespMins: 13, aiHandled: true, intent: 'price_enquiry', tags: [],
        inbound: ['Need 2,000,000 pcs of the 2ml Luer lock syringe with needle. What is your best FOB price and lead time?'],
        nextAction: 'Send proforma', nextInDays: 1,
      },
      {
        company: 'Tashkent Medline Group', contact: 'Dilshod Karimov', title: 'Procurement Director',
        country: 'Uzbekistan', region: 'Europe (non-EU)', buyerType: 'distributor', channel: 'exhibition', stage: 'qualified',
        subject: 'Met at Arab Health — follow up',
        requirement: 'Following our conversation at Arab Health, please send the catalogue and your terms for Central Asia.',
        products: ['SMB-TCU380A', 'SMB-TCU380AG'], quantity: 150_000, valueUsd: 120_000,
        ageDays: 7, lastDays: 3, firstRespMins: 18, intent: 'distributor_application', tags: ['exhibition'],
        inbound: ['Following our conversation at Arab Health, please send the catalogue and your terms for Central Asia.'],
        nextAction: 'Territory assessment', nextInDays: 3,
      },
      {
        company: 'Casablanca Santé SARL', contact: 'Nadia Benali', title: 'Category Buyer',
        country: 'Morocco', region: 'MENA', buyerType: 'distributor', channel: 'email', stage: 'sample',
        subject: 'Demande d’échantillons',
        requirement: 'Bonjour, nous souhaitons recevoir des échantillons du DIU au cuivre et le devis pour 80 000 unités.',
        products: ['SMB-TCU380A'], quantity: 80_000, valueUsd: 49_600,
        ageDays: 24, lastDays: 16, firstRespMins: 44, aiHandled: true, intent: 'sample_request', tags: [],
        inbound: ['Bonjour, nous souhaitons recevoir des échantillons du DIU au cuivre et le devis pour 80 000 unités. Cordialement.'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Bogotá Distribuciones Médicas', contact: 'Andrés Rojas', title: 'Head of Supply Chain',
        country: 'Colombia', region: 'LATAM', buyerType: 'distributor', channel: 'webform', stage: 'new',
        subject: 'INVIMA registration support',
        requirement: 'We can hold the INVIMA registration. Please confirm what documents you provide and your MOQ.',
        products: ['SMB-TCU380A'], quantity: 120_000, valueUsd: 74_400,
        ageDays: 1, lastDays: 0, firstRespMins: 16, aiHandled: true, intent: 'registration_docs', tags: ['registration', 'new-market'],
        inbound: ['We can hold the INVIMA registration. Please confirm what documents you provide and your MOQ.'],
        nextAction: 'Send document pack', nextInDays: 1,
      },
      {
        company: 'Accra Women’s Health Supplies', contact: 'Akosua Mensah', title: 'Managing Director',
        country: 'Ghana', region: 'Africa', buyerType: 'distributor', channel: 'whatsapp', stage: 'qualified',
        subject: 'Cyto kits and speculum',
        requirement: 'Interested in 5,000 cyto kits and 30,000 speculum for our clinic network.',
        products: ['SMB-CYTOKIT', 'SMB-SPECULUM'], quantity: 35_000, valueUsd: 21_150,
        ageDays: 12, lastDays: 9, firstRespMins: 22, aiHandled: true, intent: 'price_enquiry', tags: [],
        nextAction: null, nextInDays: null,
        inbound: ['Interested in 5,000 cyto kits and 30,000 speculum for our clinic network.'],
      },
      {
        company: 'Hanoi Obstetrics Hospital', contact: 'Dr. Tran Minh', title: 'Medical Director',
        country: 'Vietnam', region: 'APAC', buyerType: 'hospital', channel: 'email', stage: 'new',
        subject: 'Training for our IUD insertion team',
        requirement: 'Can you run a training session on insertion technique for 25 providers, and supply the pocket training models?',
        products: ['SMB-TRAINING-MODEL'], quantity: 30, valueUsd: 3_500,
        ageDays: 2, lastDays: 1, firstRespMins: 31, aiHandled: true, intent: 'training', tags: ['training'],
        inbound: ['Can you run a training session on insertion technique for 25 providers, and supply the pocket training models?'],
        nextAction: 'Propose webinar dates', nextInDays: 3,
      },
      {
        company: 'Baku Medical Trading', contact: 'Leyla Aliyeva', title: 'Category Buyer',
        country: 'Azerbaijan', region: 'Europe (non-EU)', buyerType: 'distributor', channel: 'webform', stage: 'lost',
        subject: 'IUD enquiry',
        requirement: 'Wanted 50,000 units but could not meet MOQ and registration requirements.',
        products: ['SMB-TCU380A'], quantity: 5_000, valueUsd: 31_000,
        ageDays: 88, lastDays: 55, firstRespMins: 240, intent: 'price_enquiry', tags: [],
        status: 'lost', lostReason: 'No registration holder in market; volume below viable first shipment',
        inbound: ['We want 50,000 units. We do not have a registration yet.'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Medisul Distribuidora Ltda', account: 'Medisul Distribuidora Ltda',
        contact: 'Luciana Moreira', title: 'Procurement Director', country: 'Brazil', region: 'LATAM',
        buyerType: 'distributor', channel: 'portal', stage: 'won',
        subject: 'Top-up order — insertion kits',
        requirement: 'Top-up of 15,000 insertion kits ahead of the Q1 campaign.',
        products: ['SMB-IUD-KIT'], quantity: 15_000, valueUsd: 118_500,
        ageDays: 52, lastDays: 20, firstRespMins: 11, intent: 'order_status', tags: ['repeat-order'], status: 'won',
        inbound: ['Top-up of 15,000 insertion kits ahead of the Q1 campaign please.'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Karachi Health Distributors', contact: 'Imran Sheikh', title: 'Managing Director',
        country: 'Pakistan', region: 'APAC', buyerType: 'distributor', channel: 'whatsapp', stage: 'sample',
        subject: 'Cu 250 and Cu 375 samples',
        requirement: 'Send samples of Cu 250 and Cu 375. Also advise on DRAP registration support.',
        products: ['SMB-CU250', 'SMB-CU375'], quantity: 250_000, valueUsd: 133_750,
        ageDays: 37, lastDays: 27, firstRespMins: 35, intent: 'sample_request', tags: ['registration', 'stalled'],
        inbound: ['Send samples of Cu 250 and Cu 375. Also advise on DRAP registration support.'],
        nextAction: null, nextInDays: null,
      },
      {
        company: 'Nairobi County Health Department', contact: 'James Kariuki', title: 'Programme Officer',
        country: 'Kenya', region: 'Africa', buyerType: 'ministry', channel: 'email', stage: 'registration',
        subject: 'County framework agreement',
        requirement: 'County framework for 300,000 IUDs annually. Need the UNFPA prequalification letter and PPB registration evidence.',
        products: ['SMB-TCU380A'], quantity: 300_000, valueUsd: 186_000,
        ageDays: 44, lastDays: 10, firstRespMins: 42, intent: 'tender', tags: ['tender', 'framework'],
        inbound: ['County framework for 300,000 IUDs annually. Please send the UNFPA prequalification letter and PPB registration evidence.'],
        nextAction: 'Submit framework documents', nextInDays: 4,
      },
    ];

    const leadIds: string[] = [];
    let seq = 410;

    leadSpecs.forEach((spec, idx) => {
      const id = uid('led');
      leadIds.push(id);
      seq += int(1, 4);
      const created = daysAgo(spec.ageDays);
      if (spec.ageDays === 0) created.setTime(minutesAgo(int(25, 400)).getTime());
      const createdIso = iso(created);
      const lastIso = iso(spec.lastDays === 0 ? minutesAgo(int(5, 90)) : daysAgo(spec.lastDays));
      const slaHours = spec.buyerType === 'ministry' || spec.intent === 'tender' ? 2 : spec.channel === 'whatsapp' ? 1 : 4;
      const accId = spec.account ? accountIds[spec.account] : null;

      insert('leads', {
        id,
        ref: `ENQ-2026-${String(seq).padStart(4, '0')}`,
        account_id: accId,
        contact_id: null,
        contact_name: spec.contact,
        company: spec.company,
        email: `${spec.contact.toLowerCase().split(' ').pop()}@${(spec.company ?? 'example').toLowerCase().replace(/[^a-z]+/g, '').slice(0, 16)}.com`,
        phone: `+${int(1, 99)} ${int(100, 999)} ${int(100000, 999999)}`,
        country: spec.country,
        region: spec.region,
        buyer_type: spec.buyerType,
        channel: spec.channel,
        source_detail: spec.channel === 'webform' ? 'smbcorpn.com — Business Enquiry Form'
          : spec.channel === 'whatsapp' ? 'WhatsApp Business +91 98191 69632'
            : spec.channel === 'email' ? 'sales@smbcorpn.com'
              : spec.channel === 'exhibition' ? 'Arab Health, Dubai'
                : spec.channel === 'portal' ? 'Partner portal' : 'Inbound call',
        subject: spec.subject,
        requirement: spec.requirement,
        products: JSON.stringify(spec.products),
        quantity: spec.quantity,
        value_usd: spec.valueUsd,
        stage: spec.stage,
        status: spec.status ?? (spec.stage === 'won' ? 'won' : spec.stage === 'lost' ? 'lost' : 'open'),
        lost_reason: spec.lostReason ?? null,
        score: 0,
        intent: spec.intent ?? null,
        priority: spec.priority ?? 'normal',
        owner_id: ownerFor(spec.region),
        regulatory_note: null,
        incoterm: pick(['FOB Nhava Sheva', 'CIF', 'CFR']),
        tags: JSON.stringify(spec.tags ?? []),
        ai_handled: spec.aiHandled ? 1 : 0,
        ai_confidence: spec.aiHandled ? Number((0.72 + rnd() * 0.22).toFixed(2)) : 0,
        escalated: spec.escalated ? 1 : 0,
        created_at: createdIso,
        first_response_at: spec.firstRespMins !== null ? iso(new Date(created.getTime() + spec.firstRespMins * 60_000)) : null,
        sla_due_at: iso(new Date(created.getTime() + slaHours * 3_600_000)),
        last_activity_at: lastIso,
        next_action: spec.nextAction ?? null,
        next_action_at: spec.nextInDays != null ? iso(new Date(Date.now() + spec.nextInDays * 86_400_000)) : null,
        closed_at: spec.status === 'won' || spec.status === 'lost' ? lastIso : null,
      });

      /* conversation */
      const inbound = spec.inbound ?? [spec.requirement];
      let t = created.getTime();
      inbound.forEach((body, i) => {
        insert('messages', {
          id: uid('msg'), lead_id: id, channel: spec.channel === 'webform' ? 'email' : spec.channel,
          direction: 'in', author_type: 'contact', author_name: spec.contact,
          subject: i === 0 ? spec.subject : `Re: ${spec.subject}`,
          body, language: 'English', delivery: 'delivered', ai_generated: 0,
          created_at: iso(new Date(t)),
        });
        t += int(20, 60) * 3_600_000;

        if (i === 0 && spec.firstRespMins !== null) {
          insert('messages', {
            id: uid('msg'), lead_id: id, channel: spec.channel === 'webform' ? 'email' : spec.channel,
            direction: 'out', author_type: spec.aiHandled ? 'ai' : 'agent',
            author_name: spec.aiHandled ? 'SMB Assist' : staffName(staff, ownerFor(spec.region), userIds),
            subject: `Re: ${spec.subject}`,
            body: replyFor(spec.intent ?? 'general', spec.contact.split(' ')[0], spec.country),
            language: 'English', delivery: 'read',
            ai_generated: spec.aiHandled ? 1 : 0,
            ai_confidence: spec.aiHandled ? Number((0.72 + rnd() * 0.22).toFixed(2)) : null,
            created_at: iso(new Date(created.getTime() + spec.firstRespMins * 60_000)),
          });
        }
      });

      /* timeline */
      insert('activities', {
        id: uid('act'), lead_id: id, account_id: accId, type: 'note',
        actor_type: 'contact', actor_name: spec.contact,
        summary: `Enquiry received via ${spec.channel}`,
        detail: spec.requirement.slice(0, 180), meta: '{}', created_at: createdIso,
      });
      if (spec.aiHandled) {
        insert('activities', {
          id: uid('act'), lead_id: id, account_id: accId, type: 'ai_reply',
          actor_type: 'ai', actor_name: 'SMB Assist',
          summary: `Replied automatically — ${(spec.intent ?? 'general').replace(/_/g, ' ')}`,
          detail: 'Intent classified, catalogue items matched, guardrails passed.',
          meta: '{}', created_at: iso(new Date(created.getTime() + (spec.firstRespMins ?? 10) * 60_000)),
        });
      }
      const stageOrder = ['new', 'qualified', 'sample', 'quotation', 'registration', 'negotiation', 'won', 'lost'];
      const upto = stageOrder.indexOf(spec.stage);
      for (let s = 1; s <= upto && s < 7; s++) {
        insert('activities', {
          id: uid('act'), lead_id: id, account_id: accId, type: 'stage_change',
          actor_type: 'user', actor_name: staffName(staff, ownerFor(spec.region), userIds),
          summary: `Stage moved to ${stageOrder[s]}`, detail: null, meta: '{}',
          created_at: iso(new Date(created.getTime() + s * Math.max(1, spec.ageDays / Math.max(upto, 1)) * 86_400_000 * 0.8)),
        });
      }
      if (spec.escalated) {
        insert('activities', {
          id: uid('act'), lead_id: id, account_id: accId, type: 'assignment',
          actor_type: 'system', actor_name: 'Escalation policy',
          summary: spec.intent === 'complaint' ? 'Escalated to Quality Assurance' : 'Escalated to Export Head — tender desk',
          detail: 'Guardrail triggered — human authorship required.', meta: '{}', created_at: lastIso,
        });
      }
    });

    /* ── tickets ───────────────────────────────────────────────────────── */
    const ticketSpecs: Array<[string, string, string, string, string, string, number, string | null]> = [
      // account, subject, category, severity, status, channel, ageDays, capa
      ['Saint Mary Teaching Hospital', 'Torn pouch on 3 units, batch IUD-25-0914', 'product_complaint', 'high', 'in_progress', 'whatsapp', 0, 'CAPA-2026-018'],
      ['Medisul Distribuidora Ltda', 'CoA required for batch IUD-25-1102 before customs release', 'documentation', 'high', 'open', 'email', 1, null],
      ['Grupo Farmacéutico Delta', 'Spanish IFU and legalised FSC for COFEPRIS', 'regulatory', 'normal', 'awaiting_customer', 'email', 6, null],
      ['Rift Valley Medical Supplies', 'KEBS PVoC inspection booking for container KE-4471', 'logistics', 'normal', 'open', 'email', 2, null],
      ['Northgate Medical Supply Inc.', 'Health Canada licence copies for customs file', 'documentation', 'normal', 'resolved', 'portal', 9, null],
      ['Al Rasheed Medical Est.', 'Arabic labelling artwork approval', 'regulatory', 'normal', 'in_progress', 'portal', 4, null],
      ['Lagos Health Partners Ltd', 'Shipment NG-2291 delayed at Apapa port', 'logistics', 'high', 'in_progress', 'whatsapp', 3, null],
      ['Clínica Saúde Distribuição', 'UDI data file for Infarmed', 'regulatory', 'normal', 'open', 'email', 5, null],
      ['Nile Pharma Trading', 'Overdue invoice INV-2025-884', 'order', 'normal', 'awaiting_customer', 'email', 18, null],
      ['Marie Stopes Regional Office', 'Provider training materials in French', 'training', 'low', 'open', 'email', 7, null],
      ['Mekong Health Distribution JSC', 'CSDT dossier section 4 clarification', 'regulatory', 'normal', 'in_progress', 'email', 11, null],
      ['Sanjeevani Hospitals Pvt Ltd', 'Insertion technique refresher for new residents', 'training', 'low', 'resolved', 'phone', 22, null],
      ['Pacific Care Supplies Corp.', 'Expiry dating requirement for DOH bid', 'documentation', 'normal', 'open', 'email', 4, null],
      ['Gulf Crescent Healthcare LLC', 'Sample courier not received', 'logistics', 'normal', 'resolved', 'whatsapp', 14, null],
    ];
    let tseq = 117;
    const qaId = userIds['kavita.rao@smbcorpn.com'];
    const raId = userIds['vikram.patil@smbcorpn.com'];
    ticketSpecs.forEach(([account, subject, category, severity, status, channel, ageDays, capa]) => {
      tseq += 1;
      const created = daysAgo(ageDays);
      if (ageDays === 0) created.setTime(minutesAgo(int(30, 300)).getTime());
      const slaH = severity === 'critical' ? 4 : severity === 'high' ? 8 : 24;
      insert('tickets', {
        id: uid('tkt'), ref: `TKT-2026-${String(tseq).padStart(4, '0')}`,
        account_id: accountIds[account] ?? null, lead_id: null,
        contact_name: null, subject, description: subject,
        category, severity, status, channel,
        assignee_id: category === 'product_complaint' ? qaId : category === 'regulatory' ? raId : ownerFor(accountSeed.find((a) => a[0] === account)?.[4] ?? 'Africa'),
        batch_ref: capa ? 'IUD-25-0914' : null, capa_ref: capa,
        qms_flag: category === 'product_complaint' ? 1 : 0,
        sla_due_at: iso(new Date(created.getTime() + slaH * 3_600_000)),
        // Only genuinely neglected tickets count as breached — most get a first
        // response inside the window even when they stay open for longer.
        breached: status === 'open' && ageDays >= 5 ? 1 : 0,
        created_at: iso(created), updated_at: iso(daysAgo(Math.max(0, ageDays - 1))),
        resolved_at: status === 'resolved' ? iso(daysAgo(Math.max(0, ageDays - 2))) : null,
      });
    });

    /* ── orders ────────────────────────────────────────────────────────── */
    const orderSpecs: Array<[string, string, string, number, number, string, string, string]> = [
      // account, type, status, total, ageDays, incoterm, destination, carrier
      ['Medisul Distribuidora Ltda', 'order', 'shipped', 248000, 24, 'CIF Santos', 'Santos, Brazil', 'Maersk'],
      ['Medisul Distribuidora Ltda', 'order', 'in_production', 118500, 9, 'CIF Santos', 'Santos, Brazil', 'Maersk'],
      ['Northgate Medical Supply Inc.', 'proforma', 'sent', 191000, 3, 'FOB Nhava Sheva', 'Montreal, Canada', '—'],
      ['Northgate Medical Supply Inc.', 'order', 'delivered', 164000, 78, 'FOB Nhava Sheva', 'Montreal, Canada', 'CMA CGM'],
      ['Lagos Health Partners Ltd', 'order', 'shipped', 248000, 12, 'CFR Lagos', 'Apapa, Nigeria', 'MSC'],
      ['Al Rasheed Medical Est.', 'proforma', 'sent', 348000, 5, 'CIF Dammam', 'Dammam, Saudi Arabia', '—'],
      ['Iberia Gynaecology Supplies SL', 'proforma', 'sent', 158400, 7, 'CIF Barcelona', 'Barcelona, Spain', '—'],
      ['UNFPA Procurement Services Branch', 'order', 'delivered', 892000, 140, 'FCA Mumbai', 'Copenhagen, Denmark', 'DSV'],
      ['Federal Ministry of Health — Family Health', 'order', 'delivered', 640000, 210, 'CIF Djibouti', 'Djibouti', 'MSC'],
      ['Sanjeevani Hospitals Pvt Ltd', 'order', 'delivered', 70600, 31, 'EXW Mumbai', 'Pune, India', 'Local'],
      ['Rift Valley Medical Supplies', 'quotation', 'draft', 53000, 2, 'CIF Mombasa', 'Mombasa, Kenya', '—'],
      ['Pacific Care Supplies Corp.', 'proforma', 'accepted', 186000, 15, 'CIF Manila', 'Manila, Philippines', '—'],
      ['Marie Stopes Regional Office', 'order', 'in_production', 177000, 6, 'CIF Mombasa', 'Mombasa, Kenya', 'MSC'],
      ['Kyiv Medical Import LLC', 'quotation', 'sent', 55200, 8, 'CIF Gdansk', 'Gdansk, Poland', '—'],
    ];
    let oseq = 90;
    orderSpecs.forEach(([account, type, status, total, ageDays, incoterm, destination, carrier]) => {
      oseq += 1;
      const created = daysAgo(ageDays);
      const items = pickItems(total);
      insert('orders', {
        id: uid('ord'),
        ref: `${type === 'order' ? 'SO' : type === 'proforma' ? 'PI' : 'QT'}-2026-${String(oseq).padStart(4, '0')}`,
        account_id: accountIds[account], lead_id: null, type, status,
        items: JSON.stringify(items), total_usd: total, incoterm,
        payment_terms: pick(['100% irrevocable LC at sight', '30% advance / 70% against BL copy']),
        po_ref: status === 'draft' || status === 'sent' ? null : `PO-${int(10000, 99999)}`,
        carrier: carrier === '—' ? null : carrier,
        awb: ['shipped', 'delivered'].includes(status) ? `${carrier.slice(0, 3).toUpperCase()}${int(1000000, 9999999)}` : null,
        port_of_loading: 'Nhava Sheva (INNSA)', destination,
        eta: ['shipped', 'in_production'].includes(status) ? iso(new Date(Date.now() + int(6, 40) * 86_400_000)) : null,
        shipped_at: ['shipped', 'delivered'].includes(status) ? iso(daysAgo(Math.max(1, ageDays - 4))) : null,
        created_at: iso(created),
        valid_until: type !== 'order' ? iso(new Date(created.getTime() + 30 * 86_400_000)) : null,
      });
    });

    /* ── documents ─────────────────────────────────────────────────────── */
    const docs: Array<[string, string, string | null, string | null]> = [
      ['ISO 13485:2016 certificate', 'certificate', null, null],
      ['ISO 14001:2015 certificate', 'certificate', null, null],
      ['CE certificate — Class Is, EU MDR 2017/745', 'certificate', null, null],
      ['Declaration of Conformity', 'certificate', null, null],
      ['Free Sale Certificate — Mumbai unit', 'certificate', null, null],
      ['Free Sale Certificate — Umbergaon unit', 'certificate', null, null],
      ['BGMP / ANVISA certificate', 'certificate', null, null],
      ['UNFPA prequalification listing', 'certificate', null, null],
      ['Health Canada licence 95711 — TCu 380A', 'certificate', 'SMB-TCU380A', null],
      ['Health Canada licence 97877 — TCu 380Ag', 'certificate', 'SMB-TCU380AG', null],
      ['Instructions for Use — TCu 380A (EN)', 'ifu', 'SMB-TCU380A', null],
      ['Instructions for Use — TCu 380Ag (EN)', 'ifu', 'SMB-TCU380AG', null],
      ['Product catalogue 2026', 'catalogue', null, null],
      ['Certificate of Analysis — batch IUD-25-1102', 'coa', 'SMB-TCU380A', 'Medisul Distribuidora Ltda'],
      ['Certificate of Analysis — batch IUD-25-0914', 'coa', 'SMB-TCU380A', 'Lagos Health Partners Ltd'],
      ['Packing list — SO-2026-0091', 'packing_list', null, 'Medisul Distribuidora Ltda'],
      ['Commercial invoice — SO-2026-0091', 'invoice', null, 'Medisul Distribuidora Ltda'],
      ['Commercial invoice — SO-2026-0095', 'invoice', null, 'Lagos Health Partners Ltd'],
    ];
    docs.forEach(([name, type, sku, account]) => {
      insert('documents', {
        id: uid('doc'), account_id: account ? accountIds[account] : null, order_id: null,
        name, type, product_sku: sku, size_kb: int(180, 4200),
        issued_at: iso(daysAgo(int(10, 700))),
        expires_at: type === 'certificate' ? iso(new Date(Date.now() + int(120, 1200) * 86_400_000)) : null,
        visible_to_client: 1, created_at: iso(daysAgo(int(10, 700))),
      });
    });

    /* ── automations ───────────────────────────────────────────────────── */
    const autos: Array<[string, string, string, unknown[], unknown[], string | null, number]> = [
      [
        'Instant acknowledgement — WhatsApp',
        'Every WhatsApp enquiry is acknowledged within seconds, assigned to the regional desk and given a 1-hour response clock.',
        'lead.created',
        [{ field: 'lead.channel', op: 'eq', value: 'whatsapp' }],
        [
          { type: 'assign_owner' },
          { type: 'set_sla', hours: 1 },
          { type: 'score_lead' },
          { type: 'ai_reply', threshold: 0.78 },
        ],
        'whatsapp', 1,
      ],
      [
        'Website enquiry triage',
        'Classifies the Business Enquiry Form submission, scores it, drafts a reply and starts the 3-touch nurture sequence.',
        'lead.created',
        [{ field: 'lead.channel', op: 'eq', value: 'webform' }],
        [
          { type: 'assign_owner' },
          { type: 'set_sla', hours: 4 },
          { type: 'score_lead' },
          { type: 'ai_reply', threshold: 0.8 },
          { type: 'start_sequence', sequence: 'new_enquiry_3touch' },
        ],
        'webform', 2,
      ],
      [
        'Inbox triage — sales@smbcorpn.com',
        'Reads the mailbox, classifies intent, drafts the reply and routes anything regulatory to the RA desk.',
        'lead.created',
        [{ field: 'lead.channel', op: 'eq', value: 'email' }],
        [{ type: 'assign_owner' }, { type: 'set_sla', hours: 4 }, { type: 'score_lead' }, { type: 'ai_reply', threshold: 0.8 }],
        'email', 3,
      ],
      [
        'Product complaint → Quality Assurance',
        'Any message with complaint language raises a QMS ticket with a CAPA reference and sends an acknowledgement only — never a conclusion.',
        'lead.created',
        [{ field: 'lead.intent', op: 'eq', value: 'complaint' }],
        [
          { type: 'create_ticket', category: 'product_complaint', severity: 'high', subject: 'Product complaint — investigation required', assign_to_qa: true },
          { type: 'escalate', to: 'Quality Assurance', reason: 'ISO 13485 complaint handling' },
          { type: 'add_tag', tag: 'qms' },
        ],
        null, 4,
      ],
      [
        'Tender and donor bids → Export Head',
        'Tenders are never auto-answered. The enquiry is tagged, escalated and the tender countdown sequence begins.',
        'lead.created',
        [{ field: 'lead.intent', op: 'eq', value: 'tender' }],
        [
          { type: 'escalate', to: 'Export Head — tender desk', reason: 'Commercial terms must be human-authored' },
          { type: 'add_tag', tag: 'tender' },
          { type: 'start_sequence', sequence: 'tender_watch' },
          { type: 'notify', target: 'Head of Export Sales', via: 'push' },
        ],
        null, 5,
      ],
      [
        'High-value enquiry alert',
        'Enquiries above USD 250,000 notify the Head of Export Sales and are marked high priority.',
        'lead.created',
        [{ field: 'lead.value_usd', op: 'gte', value: 250000 }],
        [{ type: 'notify', target: 'Head of Export Sales', via: 'push' }, { type: 'add_tag', tag: 'high-value' }],
        null, 6,
      ],
      [
        'Registration gap watch',
        'When a market has no registration holder, the regulatory desk is looped in before a proforma is issued.',
        'stage.changed',
        [{ field: 'lead.stage', op: 'in', value: ['quotation', 'negotiation'] }],
        [{ type: 'notify', target: 'Regulatory Affairs Lead', via: 'in-app' }, { type: 'add_tag', tag: 'registration-check' }],
        null, 7,
      ],
      [
        'Stalled deal recovery',
        'A deal that passes 1.75× the benchmark time in stage is re-scored and enrolled in the re-engagement sequence.',
        'deal.stalled',
        [],
        [{ type: 'score_lead' }, { type: 'start_sequence', sequence: 'reengage_3touch' }, { type: 'notify', target: 'owner', via: 'in-app' }],
        null, 8,
      ],
      [
        'SLA breach escalation',
        'If first response is still outstanding at 80% of the SLA window, the regional manager is alerted.',
        'sla.at_risk',
        [],
        [{ type: 'notify', target: 'Head of Export Sales', via: 'push' }, { type: 'escalate', to: 'Head of Export Sales', reason: 'First-response SLA at risk' }],
        null, 9,
      ],
    ];
    const autoIds: Array<{ id: string; name: string; trigger: string }> = [];
    autos.forEach(([name, description, trigger, conditions, actions, channel, order]) => {
      const runs = int(40, 520);
      const id = uid('aut');
      autoIds.push({ id, name: String(name), trigger: String(trigger) });
      insert('automations', {
        id, name, description, trigger,
        conditions: JSON.stringify(conditions), actions: JSON.stringify(actions),
        channel, enabled: 1, runs, success: Math.round(runs * (0.86 + rnd() * 0.12)),
        last_run_at: iso(minutesAgo(int(3, 600))), sort_order: order,
        created_by: 'Anita Deshpande', created_at: iso(daysAgo(int(60, 320))),
      });
    });

    /* ── automation run log ────────────────────────────────────────────────
     * The counters above are lifetime totals; this is the recent tail the
     * execution log shows. Skips are recorded as deliberately as executions —
     * a rule that declined to fire is the audit trail's most useful entry.   */
    const RUN_DETAIL: Record<string, string[]> = {
      executed: [
        'Assigned to the LATAM desk · 1h response clock started · reply drafted and sent',
        'Assigned to the Africa desk · 4h response clock started · reply drafted, held for review',
        'Scored 62/100 · enrolled in new_enquiry_3touch',
        'Classified as registration_docs · document pack listed · routed to Regulatory Affairs',
        'Tagged high-value · Head of Export Sales notified',
      ],
      skipped: [
        'Channel did not match: email enquiry, rule is WhatsApp-only',
        'Intent did not match: price_enquiry, rule listens for complaint',
        'Value below the USD 250,000 threshold',
        'Deal within the stage benchmark — no stall to recover',
        'First response already sent inside the SLA window',
      ],
      escalated: [
        'Tender detected — auto-reply suppressed, routed to the tender desk',
        'Complaint language detected — QA ticket raised, acknowledgement only',
      ],
      failed: ['Contact has no verified WhatsApp number on file — fell back to email'],
    };
    const leadPool = leadIds.slice(0, 24);
    for (let i = 0; i < 64; i += 1) {
      const auto = autoIds[int(0, autoIds.length - 1)];
      // Roughly two in five evaluations decline to fire, which is what a
      // policy with real conditions looks like in practice.
      const roll = int(0, 99);
      const outcome = roll < 54 ? 'executed' : roll < 92 ? 'skipped' : roll < 98 ? 'escalated' : 'failed';
      const pool = RUN_DETAIL[outcome];
      insert('automation_runs', {
        id: uid('run'), automation_id: auto.id,
        lead_id: leadPool[int(0, leadPool.length - 1)] ?? null, ticket_id: null,
        outcome, detail: pool[int(0, pool.length - 1)],
        duration_ms: outcome === 'skipped' ? int(1, 6) : int(14, 240),
        created_at: iso(minutesAgo(int(4, 4320))),
      });
    }

    /* ── templates ─────────────────────────────────────────────────────── */
    const tpls: Array<[string, string, string, string, string]> = [
      ['Enquiry acknowledgement', 'whatsapp', 'general', '', 'Thank you for contacting SMB Corporation of India. Our export desk has your enquiry and will reply today. May I confirm the destination market and indicative quantity?'],
      ['Indicative offer — IUD range', 'email', 'price_enquiry', 'SMB indicative offer — {{product}}', 'Dear {{first_name}},\n\nThank you for your enquiry from {{country}}. Indicative terms for {{product}}: MOQ {{moq}}, lead time {{lead_time}} days, {{price}} FOB Nhava Sheva.\n\nA signed proforma invoice supersedes these indicative figures.'],
      ['Sample dispatch confirmation', 'email', 'sample_request', 'Sample dispatch — {{ref}}', 'Dear {{first_name}},\n\nWe will dispatch the sample set with the Instructions for Use and the applicable CE certificate. Please confirm the courier address, consignee and your courier account number.'],
      ['Certification pack', 'email', 'registration_docs', 'Regulatory document pack — SMB', 'Dear {{first_name}},\n\nAttached: ISO 13485:2016, ISO 14001:2015, CE under EU MDR 2017/745, Free Sale Certificates for both units, BGMP/ANVISA and the UNFPA prequalification listing.'],
      ['Complaint acknowledgement', 'email', 'complaint', 'Acknowledgement of your complaint — {{ref}}', 'Dear {{first_name}},\n\nThank you for reporting this. Your report is logged with our Quality Assurance team under ISO 13485:2016. Please send the batch number, quantity affected and photographs so the investigation can begin.'],
      ['Partner questionnaire', 'email', 'distributor_application', 'Distribution partnership — next steps', 'Dear {{first_name}},\n\nTo assess the territory we need: company profile and trade licence, existing portfolio and channels, regulatory capability in {{country}}, indicative annual volumes, and storage capacity.'],
      ['Proforma follow-up', 'whatsapp', 'price_enquiry', '', 'Following up on proforma {{ref}}, valid until {{valid_until}}. Is there anything outstanding on pricing, documentation or the registration pathway that we can help close out?'],
      ['Shipment status', 'whatsapp', 'order_status', '', 'Your consignment {{awb}} is with {{carrier}}, ETA {{eta}} at {{destination}}. Shipping documents are in the partner portal.'],
      ['Tender acknowledgement', 'email', 'tender', 'Tender {{tender_ref}} — acknowledgement', 'Dear {{first_name}},\n\nConfirming receipt of the tender documents. Our tender desk has begun the submission pack. Please confirm the closing date, lot structure and bid security format.'],
      ['Re-engagement nudge', 'whatsapp', 'general', '', 'Is this requirement still active for this quarter? A yes or no is enough and tells us whether to hold the production slot.'],
    ];
    tpls.forEach(([name, channel, intent, subject, body]) => {
      insert('templates', {
        id: uid('tpl'), name, channel, language: 'English', intent,
        subject: subject || null, body,
        variables: JSON.stringify([...body.matchAll(/{{(\w+)}}/g)].map((m) => m[1])),
        usage_count: int(14, 480), approved: 1, created_at: iso(daysAgo(int(40, 400))),
      });
    });

    /* ── settings (AI agent configuration) ─────────────────────────────── */
    const aiConfig = {
      persona: 'SMB Assist — export sales desk',
      tone: 'Professional, concise, British English. No marketing adjectives.',
      languages: ['English', 'Spanish', 'Portuguese', 'French', 'Arabic'],
      autoSendThreshold: 0.78,
      workingHours: 'Mon–Sat 09:30–18:30 IST, with 24/7 acknowledgement',
      knowledgeSources: [
        'Product catalogue (20 SKUs) with MOQ, lead time and approvals',
        'Certification library — ISO 13485, CE/EU MDR, BGMP, MDSAP, UNFPA, Health Canada licences',
        'Country registration matrix (17 markets)',
        'Objection library with SMB proof points',
        'Reply template library (10 approved templates)',
      ],
      escalation: [
        'Product complaints → Quality Assurance, acknowledgement only',
        'Tenders and donor bids → Export Head, no auto-reply',
        'Clinical questions → Medical Affairs, IFU referral only',
        'Registration timelines → Regulatory Affairs',
        'Deals above USD 250,000 → Head of Export Sales notified',
      ],
    };
    insert('settings', { key: 'ai_config', value: JSON.stringify(aiConfig), updated_at: iso() });
    insert('settings', {
      key: 'sla_policy',
      value: JSON.stringify({ whatsapp: 1, email: 4, webform: 4, phone: 2, tender: 2, complaint: 2, portal: 4 }),
      updated_at: iso(),
    });
    insert('settings', { key: 'sequences', value: JSON.stringify(SEQUENCES.map((s) => s.id)), updated_at: iso() });

    /* ── daily metrics (90 days) ───────────────────────────────────────── */
    for (let d = 89; d >= 0; d--) {
      const date = daysAgo(d);
      const dow = date.getDay();
      const weekend = dow === 0;
      const base = weekend ? 3 : int(9, 22);
      const growth = 1 + (89 - d) / 300;
      const newLeads = Math.max(1, Math.round(base * growth));
      const wa = Math.round(newLeads * 0.42);
      const em = Math.round(newLeads * 0.34);
      const wf = Math.max(0, newLeads - wa - em);
      const ai = Math.round(newLeads * (0.52 + (89 - d) / 400));
      insert('metrics_daily', {
        day: dayKey(date),
        leads_new: newLeads,
        leads_won: rnd() > 0.78 ? int(1, 3) : 0,
        leads_lost: rnd() > 0.85 ? 1 : 0,
        whatsapp_in: wa, email_in: em, webform_in: wf,
        ai_replies: ai, human_replies: Math.max(0, newLeads - ai),
        avg_first_response_mins: Number((46 - (89 - d) * 0.33 + rnd() * 9).toFixed(1)),
        sla_met: Math.round(newLeads * (0.82 + (89 - d) / 700)),
        sla_total: newLeads,
        pipeline_usd: Math.round(4_200_000 + (89 - d) * 14_000 + rnd() * 120_000),
        won_usd: rnd() > 0.78 ? int(40_000, 320_000) : 0,
      });
    }

    /* ── audit log ─────────────────────────────────────────────────────── */
    const auditSeed: Array<[string, string, string, string]> = [
      ['Anita Deshpande', 'manager', 'automation.enabled', 'Stalled deal recovery'],
      ['Girish R. Shah', 'admin', 'report.exported', 'Pipeline by region — Q4'],
      ['Rohan Mehta', 'agent', 'quote.sent', 'PI-2026-0093 — Northgate Medical Supply Inc.'],
      ['Dr. Kavita Rao', 'manager', 'ticket.escalated', 'TKT-2026-0118 — CAPA-2026-018 opened'],
      ['SMB Assist', 'ai', 'message.auto_sent', 'ENQ-2026-0468 — sample request answered'],
      ['Vikram Patil', 'agent', 'document.shared', 'CE certificate → Clínica Saúde Distribuição'],
      ['Anita Deshpande', 'manager', 'guardrail.updated', 'Auto-send threshold 0.75 → 0.78'],
      ['Luciana Moreira', 'client', 'portal.login', 'Medisul Distribuidora Ltda'],
    ];
    auditSeed.forEach(([actor, role, action, entity], i) => {
      insert('audit_log', {
        id: uid('aud'), actor, actor_role: role, action, entity,
        entity_id: null, meta: '{}', ip: `10.4.${int(1, 40)}.${int(2, 250)}`,
        created_at: iso(hoursAgo(i * 3 + int(1, 4))),
      });
    });
  });
}

function staffName(staff: Array<[string, string, string, string, string, string]>, id: string, ids: Record<string, string>): string {
  const email = Object.keys(ids).find((k) => ids[k] === id);
  return staff.find((s) => s[1] === email)?.[0] ?? 'SMB Export Desk';
}

function pickItems(total: number) {
  const p = CATALOGUE[Math.floor(rnd() * 6)];
  const qty = Math.max(p.moq, Math.round(total / Math.max(p.indicativeUsd, 0.05)));
  return [{ sku: p.sku, name: p.name, qty, unit: p.unit, unitPriceUsd: p.indicativeUsd, lineUsd: total }];
}

function replyFor(intent: string, first: string, country: string): string {
  const map: Record<string, string> = {
    price_enquiry: `Dear ${first},\n\nThank you for your enquiry. Indicative terms are below, with MOQ, lead time and the applicable approvals for ${country}. A signed proforma invoice supersedes these indicative figures.\n\nTo issue the proforma we need the confirmed quantity and sizes, delivery port, labelling language and your registration status.`,
    sample_request: `Dear ${first},\n\nWe are glad to send a sample set for evaluation, together with the Instructions for Use and the applicable CE certificate. Please confirm the courier address, consignee name and telephone number.`,
    registration_docs: `Dear ${first},\n\nOur regulatory desk can provide ISO 13485:2016, ISO 14001:2015, the CE certificate under EU MDR 2017/745, Free Sale Certificates for both units and the UNFPA prequalification listing. Please confirm whether documents need legalising and in which language.`,
    tender: `Dear ${first},\n\nThank you for sharing the procurement opportunity. Our tender desk is reviewing the documents and a named member of the export team will respond directly with the submission pack.`,
    complaint: `Dear ${first},\n\nThank you for bringing this to our attention. Your report has been logged with our Quality Assurance team under our ISO 13485:2016 quality management system. Please send the batch number, quantity affected and photographs so the investigation can begin.`,
    distributor_application: `Dear ${first},\n\nThank you for proposing a distribution partnership for ${country}. To assess the territory we ask for your company profile and trade licence, existing portfolio and channels, regulatory capability, and indicative annual volumes.`,
    order_status: `Dear ${first},\n\nThe logistics desk is confirming the current position of your consignment. Airway bill, container number and revised ETA will follow within one working day.`,
    training: `Dear ${first},\n\nWe can provide the Instructions for Use, insertion and removal technique videos, the Pocket IUD Training Model and our published clinical studies. Let me know participant numbers and your preferred time zone.`,
    general: `Dear ${first},\n\nThank you for contacting SMB Corporation of India. So that the right colleague replies in detail, could you confirm the products, indicative quantities, destination market and whether you are a distributor, hospital, NGO or government buyer?`,
  };
  return `${map[intent] ?? map.general}\n\nWarm regards,\nExport Sales Desk · SMB Corporation of India\n+91 22 4003 3099 · sales@smbcorpn.com`;
}

export { DEMO_PASSWORD };
