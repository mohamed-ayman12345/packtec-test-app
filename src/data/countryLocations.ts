export type LocationCatalog = Record<string, Record<string, string[]>>;

export const COUNTRY_LOCATIONS: LocationCatalog = {
  Egypt: {
    Cairo: [
      'Nasr City',
      'New Cairo — 5th Settlement',
      'New Cairo — 1st Settlement',
      'New Cairo — 3rd Settlement',
      'Heliopolis',
      'Maadi',
      'Katameya Industrial Area',
      'Badr Industrial City',
      'El Shorouk City',
      '15th of May Industrial Zone',
      'El Marg',
      'Ain Shams',
      'Downtown / Ramses',
      'Mokattam',
      'Zamalek',
    ],
    Giza: [
      '6th of October — 1st Industrial Zone',
      '6th of October — 2nd Industrial Zone',
      '6th of October — 3rd Industrial Zone',
      '6th of October — 4th Industrial Zone',
      '6th of October — CPC / Polaris Industrial',
      'Abu Rawash Industrial Zone',
      'Smart Village',
      'Sheikh Zayed',
      'Mohandessin',
      'Dokki',
      'Haram',
      'Faisal',
      'Hawamdiya',
    ],
    Alexandria: [
      'Borg El Arab — 1st Industrial Zone',
      'Borg El Arab — 2nd Industrial Zone',
      'Borg El Arab — 3rd Industrial Zone',
      'Borg El Arab — 4th Industrial Zone',
      'Amreya Free Zone',
      'Merghem Industrial Area',
      'Dekheila Port',
      'Alexandria Port',
      'Smouha',
      'Sidi Gaber',
      'Moharam Bek',
      'Miami / Montaza',
    ],
    Sharkia: [
      '10th of Ramadan — Industrial Zone A1-A6',
      '10th of Ramadan — Industrial Zone B1-B4',
      '10th of Ramadan — Industrial Zone C',
      '10th of Ramadan — Heavy Industry Zone',
      'Salheya El Gedida Industrial Zone',
      'Belbeis',
      'Zagazig',
      'Abu Hammad',
    ],
    Qalyubia: [
      'Obour City — 1st Industrial Zone',
      'Obour City — 2nd Industrial Zone',
      'Obour City — Extension Industrial Zone',
      'Shubra El Kheima',
      'Qalyub',
      'El Khanka / Abu Zaabal',
      'Qaha',
      'Banha',
    ],
    Menoufia: [
      'Sadat City — Industrial Zones 1-7',
      'Quesna Industrial Zone (Mubarak)',
      'Shebin El Kom',
      'Ashmoun',
      'Menouf',
    ],
    Dakahlia: [
      'Gamasa Industrial Zone',
      'Mansoura',
      'Talkha',
      'Mit Ghamr',
      'Asafra Industrial Area',
    ],
    Gharbia: [
      'Tanta',
      'El Mahalla El Kubra',
      'Kafr El Zayat',
      'Zifta',
    ],
    Damietta: [
      'New Damietta Industrial Zone',
      'Damietta Port & Logistics Hub',
      'Damietta City',
      'Ras El Bar',
    ],
    'Port Said': [
      'East Port Said Industrial Zone (SCZone)',
      'South Port Said Industrial Area (Raswa)',
      'Port Said Free Zone',
      'Port Fouad',
    ],
    Suez: [
      'Ain Sokhna Industrial Zone (SCZone)',
      'Ataqa Industrial Zone',
      'Sokhna Port',
      'Suez City',
    ],
    Ismailia: [
      'Ismailia Industrial Zone',
      'Qantara West Industrial Zone',
      'Ismailia Technology Valley',
      'Ismailia City',
    ],
    Beheira: [
      'Wadi El Natrun Industrial Zone',
      'Boshra / Kafr El Dawar',
      'Damanhour',
      'Nubaria',
    ],
    'Beni Suef': [
      'Kom Abu Rady Industrial Zone',
      'Bayad El Arab Industrial Zone',
      'New Beni Suef',
    ],
    Fayoum: ['Kom Oshim Industrial Zone', 'Fayoum City'],
    Minya: ['New Minya Industrial Zone', 'El Matahra'],
    Asyut: ['Arab El Awamer Industrial Zone', 'New Asyut', 'El Safa'],
    Sohag: ['El Kawthar Industrial Zone', 'New Sohag'],
    'Red Sea': ['Hurghada', 'Safaga Port', 'El Gouna'],
    Aswan: ['Aswan City', 'Toshka'],
  },
  'Saudi Arabia': {
    Riyadh: [
      'Riyadh 1st Industrial City',
      'Riyadh 2nd Industrial City (MODON)',
      'Riyadh 3rd Industrial City',
      'Sudair Industrial City',
      'Al Kharj Industrial City',
      'Al Sulay Logistics District',
      'Olaya / King Fahd District',
    ],
    Jeddah: [
      'Jeddah 1st Industrial City',
      'Jeddah 2nd Industrial City',
      'Jeddah 3rd Industrial City',
      'King Abdullah Economic City (KAEC)',
      'Jeddah Islamic Port',
      'Al Khumrah Industrial Area',
    ],
    Dammam: [
      'Dammam 1st Industrial City',
      'Dammam 2nd Industrial City',
      'Dammam 3rd Industrial City',
      'King Abdulaziz Port',
    ],
    Jubail: [
      'Jubail Industrial City 1',
      'Jubail Industrial City 2',
      'Jubail Commercial Port',
    ],
    Khobar: ['Al Khobar Corniche', 'Al Thuqbah', 'Al Rakah'],
    Makkah: ['Makkah Industrial City', 'Al Sharaie', 'Al Aziziyah'],
    Madinah: ['Madinah Industrial City', 'Quba'],
    Yanbu: ['Yanbu Industrial City', 'Yanbu Commercial Port'],
    Qassim: ['Qassim 1st Industrial City', 'Buraydah', 'Unaizah'],
  },
  'United Arab Emirates': {
    Dubai: [
      'Jebel Ali Free Zone (JAFZA)',
      'Dubai Industrial City (DIC)',
      'Dubai Investment Park (DIP)',
      'Al Quoz Industrial Area 1-4',
      'Ras Al Khor Industrial Area',
      'Al Qusais Industrial Area',
      'Business Bay / Downtown',
    ],
    'Abu Dhabi': [
      'KEZAD / Khalifa Industrial Zone',
      'Mussafah Industrial Area (ICAD)',
      'Khalifa Port',
      'Al Ain Industrial City',
      'Abu Dhabi City',
    ],
    Sharjah: [
      'Al Sajaa Industrial Oasis',
      'Hamriyah Free Zone',
      'Sharjah Industrial Areas 1-18',
      'SAIF Zone',
    ],
    Ajman: ['Ajman Free Zone', 'Ajman New Industrial Area'],
    'Ras Al Khaimah': ['RAKEZ Al Hamra Industrial Zone', 'Al Ghail Industrial Zone'],
    Fujairah: ['Fujairah Free Zone', 'Fujairah Port'],
  },
  Kuwait: {
    'Kuwait City': ['Shuwaikh Industrial Area', 'Sharq', 'Mirqab'],
    Ahmadi: ['Shuaiba Industrial Area', 'Mina Abdullah Industrial Area'],
    Farwaniya: ['Sabhan Industrial Area', 'Ardiya Industrial Area', 'Rai'],
    Hawalli: ['Salmiya', 'Hawalli Commercial'],
    Jahra: ['Amghara Industrial Area', 'Jahra'],
  },
  Qatar: {
    Doha: [
      'Doha Industrial Area (Streets 1-52)',
      'New Industrial Area',
      'Ras Bufontas Free Zone',
      'Hamad Port / Um Al Houl',
      'West Bay',
    ],
    'Al Wakrah': ['Mesaieed Industrial City', 'Al Wakrah Logistics Park'],
    'Al Khor': ['Ras Laffan Industrial City', 'Al Khor'],
  },
  Bahrain: {
    Manama: ['Mina Salman Industrial Area', 'Bahrain International Investment Park (Hidd)', 'Diplomatic Area'],
    Sitra: ['Sitra Industrial Area', 'Maameer Industrial Area'],
    Askar: ['Askar Industrial Area', 'ALBA Zone'],
    Muharraq: ['Hidd Port & Industrial Zone', 'Muharraq'],
  },
  Oman: {
    Muscat: ['Rusayl Industrial City (Madayn)', 'Ghala Industrial Estate', 'Muttrah / Port Sultan Qaboos'],
    Sohar: ['Sohar Industrial City', 'Sohar Freezone & Port'],
    Salalah: ['Raysut Industrial City', 'Salalah Free Zone & Port'],
    Duqm: ['SEZAD Duqm Port & Industrial Zone'],
  },
  Jordan: {
    Amman: ['Sahab (King Abdullah II Industrial City)', 'Al-Qastal Industrial Area', 'Al-Muwaqqar Industrial Estate', 'Marka', 'Abdali'],
    Zarqa: ['Zarqa Free Zone', 'Al-Hashimiyya Industrial Zone'],
    Irbid: ['Al-Hassan Industrial Estate', 'Cyber City'],
    Aqaba: ['Aqaba Special Economic Zone (ASEZ)', 'Aqaba Container Terminal'],
  },
  Lebanon: {
    Beirut: ['Port of Beirut', 'Mkalles Industrial Zone', 'Hamra / Downtown'],
    'Mount Lebanon': ['Choueifat Industrial Area', 'Nahr El Mot', 'Zouk Mosbeh', 'Jounieh'],
    Tripoli: ['Tripoli Port & Special Economic Zone', 'Bahsas'],
  },
  Morocco: {
    Casablanca: ['Ain Sebaa Industrial Zone', 'Sidi Bernoussi Industrial Zone', 'Nouaceur Midparc', 'Port of Casablanca'],
    Tangier: ['Tanger Free Zone (TFZ)', 'Tanger Med Logistics Zone', 'Gzenaya'],
    Rabat: ['Technopolis', 'Kenitra Atlantic Free Zone'],
    Marrakech: ['Sidi Ghanem Industrial Zone'],
  },
  Tunisia: {
    Tunis: ['Ben Arous Industrial Zone', 'El Mghira Industrial Park', 'Charguia 1 & 2', 'Rades Port'],
    Sfax: ['Thyna Industrial Zone', 'Sfax Port'],
    Sousse: ['Sidi Abdelhamid Industrial Zone', 'Enfidha'],
  },
  Turkey: {
    Istanbul: ['Ikitelli OSB', 'Tuzla Industrial Zone', 'Dudullu OSB', 'Ambarli Port', 'Gebze OSB'],
    Izmir: ['Izmir Ataturk OSB', 'Aliaga Port & Industrial Zone', 'Kemalpasa'],
    Ankara: ['OSTIM Industrial Zone', 'Sincan 1st OSB', 'Ivedik OSB'],
    Mersin: ['Mersin Free Zone & Port', 'Tarsus OSB'],
    Gaziantep: ['Gaziantep Organized Industrial Zone 1-5'],
  },
  'United Kingdom': {
    London: ['Park Royal', 'Barking / Dagenham', 'London Gateway Port', 'Tilbury Port', 'Croydon'],
    Felixstowe: ['Port of Felixstowe', 'Ipswich Logistics Park'],
    Manchester: ['Trafford Park', 'Salford Quays', 'Warrington'],
    Birmingham: ['Aston / Nechells', 'Solihull', 'Hams Hall'],
    Liverpool: ['Port of Liverpool', 'Knowsley Industrial Park'],
    Bristol: ['Avonmouth Docks', 'Severnside'],
  },
  Germany: {
    Hamburg: ['Port of Hamburg', 'Billbrook Industrial Area', 'Harburg'],
    Frankfurt: ['Höchst Industrial Park', 'Offenbach', 'Kelsterbach Cargo City'],
    Munich: ['Unterschleißheim', 'Garching', 'Parsdorf'],
    Düsseldorf: ['Duisburg Inner Harbor (Logport)', 'Neuss Industrial Port'],
    Berlin: ['Adlershof', 'Marzahn CleanTech Park'],
  },
  France: {
    Paris: ['Gennevilliers Port & Logistics', 'Roissy CDG Cargo', 'Rungis', 'Garonor'],
    Marseille: ['Marseille-Fos Port', 'Vitrolles Industrial Zone'],
    Lyon: ['Port Edouard Herriot', 'Vénissieux / Saint-Priest'],
    Lille: ['Lille Port & Lesquin'],
  },
  Italy: {
    Milan: ['Assago / Rozzano', 'Monza & Brianza', 'Rho'],
    Genoa: ['Port of Genoa', 'Valpolcevera'],
    Rome: ['Pomezia Industrial Area', 'Tiburtina'],
    Bologna: ['Interporto Bologna', 'Modena'],
    Naples: ['Port of Naples', 'Nola Interporto'],
  },
  Spain: {
    Barcelona: ['Zona Franca Barcelona', 'Port of Barcelona', 'El Prat'],
    Madrid: ['Coslada Logistics Center', 'Getafe Industrial Park', 'Alcalá de Henares'],
    Valencia: ['Port of Valencia', 'Paterna Fuente del Jarro'],
    Bilbao: ['Port of Bilbao', 'Barakaldo'],
  },
  Netherlands: {
    Rotterdam: ['Port of Rotterdam', 'Maasvlakte I & II', 'Waalhaven', 'Botlek'],
    Amsterdam: ['Westpoort / Port of Amsterdam', 'Schiphol Logistics Park'],
    Eindhoven: ['Brainport Industries Campus', 'De Hurk'],
  },
  'United States': {
    'New York / New Jersey': ['Port Newark / Elizabeth', 'Edison Industrial Corridor', 'Brooklyn Navy Yard', 'Secaucus'],
    'Los Angeles': ['Port of Los Angeles / Long Beach', 'Vernon', 'City of Industry', 'Carson'],
    Houston: ['Port of Houston', 'Baytown Industrial District', 'Pasadena'],
    Chicago: ['Elk Grove Village', "O'Hare Cargo Hub", 'Joliet Intermodal'],
    Miami: ['PortMiami', 'Doral Logistics Hub', 'Medley'],
  },
  Kenya: {
    Nairobi: ['Industrial Area (Enterprise Rd)', 'Mombasa Road Corridor', 'Athi River EPZ'],
    Mombasa: ['Port of Mombasa (Kilindini)', 'Changamwe', 'Miritini'],
  },
  Nigeria: {
    Lagos: ['Apapa Port', 'Ikeja Industrial Estate', 'Lekki Free Trade Zone', 'Agbara Industrial Estate'],
    Abuja: ['Idu Industrial Layout', 'Central Business District'],
  },
};

export const COUNTRIES_LIST = Object.keys(COUNTRY_LOCATIONS);

export function getCitiesForCountry(country: string): string[] {
  if (!country || !COUNTRY_LOCATIONS[country]) return [];
  return Object.keys(COUNTRY_LOCATIONS[country]);
}

export function getLocationsForCity(country: string, city: string): string[] {
  if (!country || !city || !COUNTRY_LOCATIONS[country]?.[city]) return [];
  return COUNTRY_LOCATIONS[country][city];
}

function getRandomInt(min: number, max: number): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return min + (arr[0] % (max - min + 1));
  }
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Generates a collision-free random Job Order ID matching Pack-tec style (e.g. 26849103)
 */
export function generateRandomJobOrderId(existingIds: Iterable<string> = []): string {
  const existing = new Set(Array.from(existingIds, (id) => String(id).trim().toLowerCase()));
  const yy = new Date().getFullYear().toString().slice(-2);
  for (let i = 0; i < 50; i++) {
    const randNum = getRandomInt(100000, 999999);
    const candidate = `${yy}${randNum}`;
    if (!existing.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${yy}${getRandomInt(100000, 999999)}${getRandomInt(10, 99)}`;
}

/**
 * Generates a collision-free random Client Code (e.g. CL-8K492)
 */
export function generateRandomClientCode(existingCodes: Iterable<string> = []): string {
  const existing = new Set(Array.from(existingCodes, (c) => String(c || '').trim().toUpperCase()));
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let i = 0; i < 50; i++) {
    const c1 = letters[getRandomInt(0, letters.length - 1)];
    const c2 = letters[getRandomInt(0, letters.length - 1)];
    const digits = getRandomInt(1000, 9999);
    const candidate = `CL-${c1}${c2}-${digits}`;
    if (!existing.has(candidate)) {
      return candidate;
    }
  }
  return `CL-${getRandomInt(100000, 999999)}`;
}

/**
 * Sanitizes numeric inputs: strips all letters and invalid symbols.
 */
export function sanitizeNumericInput(raw: string, allowDecimal = true): string {
  if (!raw) return '';
  let cleaned = allowDecimal ? raw.replace(/[^0-9.]/g, '') : raw.replace(/[^0-9]/g, '');
  if (allowDecimal) {
    const firstDot = cleaned.indexOf('.');
    if (firstDot !== -1) {
      cleaned = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
    }
  }
  return cleaned;
}

/**
 * Sanitizes numeric inputs while allowing a single '-' dash to represent an unknown/not-available value.
 */
export function sanitizeNumericOrDashInput(raw: string, allowDecimal = true): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed === '-') return '-';
  // If user typed '-' at start/end of existing digits intending to replace with '-'? Keep clean digits if digits exist
  return sanitizeNumericInput(raw, allowDecimal);
}

/**
 * Sanitizes text-only (non-numeric) inputs: strips digits 0-9 while keeping Arabic/Latin letters, spaces, '-', and punctuation.
 */
export function sanitizeLettersOnlyInput(raw: string): string {
  if (!raw) return '';
  return raw.replace(/[0-9\u0660-\u0669\u06F0-\u06F9]/g, '');
}
