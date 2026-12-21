// Client-safe instant employer work-domain blocklist (~350 domains, ~4 KB)
// Paired with the authoritative 8,000+ domain server dataset and DNS MX gate in
// src/lib/server/employer-domain-gate.ts.

export const EMPLOYER_WORK_EMAIL_ERROR =
  'Please use your company work email address (you@yourcompany.com). Personal webmail, residential ISP, and disposable email domains are not accepted.'

export const EMPLOYER_INVALID_MX_ERROR =
  'This email domain cannot receive mail (no active mail server found). Please double-check your company work email address.'

// Common multi-part public suffixes where the 2-label suffix itself is NOT an organization root
const MULTI_PART_PUBLIC_SUFFIXES = new Set<string>([
  'co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'me.uk', 'net.uk', 'ltd.uk', 'plc.uk',
  'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au', 'asn.au', 'id.au',
  'co.nz', 'net.nz', 'org.nz', 'govt.nz', 'ac.nz',
  'co.jp', 'ne.jp', 'or.jp', 'ac.jp', 'go.jp', 'ed.jp',
  'com.br', 'net.br', 'org.br', 'gov.br', 'edu.br', 'ind.br', 'inf.br',
  'com.mx', 'org.mx', 'gob.mx', 'edu.mx',
  'com.cn', 'net.cn', 'org.cn', 'gov.cn', 'edu.cn',
  'com.hk', 'org.hk', 'edu.hk', 'gov.hk',
  'com.sg', 'org.sg', 'edu.sg', 'gov.sg',
  'com.tw', 'org.tw', 'edu.tw', 'gov.tw',
  'co.in', 'net.in', 'org.in', 'gov.in', 'ac.in', 'edu.in',
  'co.za', 'org.za', 'gov.za', 'ac.za', 'net.za',
  'co.kr', 'or.kr', 'go.kr', 'ac.kr', 'ne.kr',
  'co.il', 'org.il', 'gov.il', 'ac.il',
  'com.tr', 'org.tr', 'gov.tr', 'edu.tr',
  'com.ar', 'org.ar', 'gob.ar', 'edu.ar',
  'com.co', 'org.co', 'gov.co', 'edu.co',
  'com.pe', 'org.pe', 'gob.pe', 'edu.pe',
  'com.my', 'org.my', 'gov.my', 'edu.my',
  'com.ph', 'org.ph', 'gov.ph', 'edu.ph',
  'com.vn', 'org.vn', 'gov.vn', 'edu.vn',
  'com.ua', 'org.ua', 'gov.ua', 'edu.ua',
  'com.pl', 'net.pl', 'org.pl', 'edu.pl',
  'co.id', 'or.id', 'go.id', 'ac.id',
  'co.th', 'or.th', 'go.th', 'ac.th',
  'com.sa', 'org.sa', 'gov.sa', 'edu.sa',
  'com.eg', 'org.eg', 'gov.eg', 'edu.eg',
  'com.ng', 'org.ng', 'gov.ng', 'edu.ng',
  'co.ke', 'or.ke', 'go.ke', 'ac.ke',
])

export const INSTANT_BLOCKED_EMPLOYER_DOMAINS: readonly string[] = [
  // Mainstream global webmail
  'gmail.com', 'googlemail.com', 'yahoo.com', 'ymail.com', 'rocketmail.com',
  'yahoo.co.uk', 'yahoo.ca', 'yahoo.com.au', 'yahoo.de', 'yahoo.fr', 'yahoo.it',
  'yahoo.es', 'yahoo.co.in', 'yahoo.co.jp', 'yahoo.com.br', 'yahoo.com.mx',
  'yahoo.com.sg', 'yahoo.com.hk', 'yahoo.com.tw', 'yahoo.ie', 'yahoo.nl',
  'yahoo.se', 'yahoo.no', 'yahoo.dk', 'yahoo.pl', 'yahoo.gr', 'yahoo.co.nz',
  'outlook.com', 'outlook.co.uk', 'outlook.de', 'outlook.fr', 'outlook.es',
  'outlook.it', 'outlook.com.au', 'outlook.com.br', 'outlook.jp', 'outlook.kr',
  'outlook.in', 'outlook.ie', 'outlook.nl', 'outlook.be', 'outlook.at',
  'outlook.ch', 'outlook.dk', 'outlook.se', 'outlook.no', 'outlook.sa',
  'hotmail.com', 'hotmail.co.uk', 'hotmail.fr', 'hotmail.de', 'hotmail.it',
  'hotmail.es', 'hotmail.ca', 'hotmail.com.au', 'hotmail.com.br', 'hotmail.nl',
  'hotmail.be', 'hotmail.se', 'hotmail.no', 'hotmail.dk', 'hotmail.ch',
  'hotmail.co.jp', 'hotmail.co.nz', 'hotmail.co.za', 'hotmail.gr', 'hotmail.ie',
  'live.com', 'live.co.uk', 'live.ca', 'live.fr', 'live.de', 'live.it',
  'live.nl', 'live.com.au', 'live.com.mx', 'live.se', 'live.no', 'live.dk',
  'live.be', 'live.ie', 'live.jp', 'live.in', 'live.cn', 'live.at', 'live.ru',
  'msn.com', 'passport.com', 'windowslive.com',
  'icloud.com', 'me.com', 'mac.com',
  'aol.com', 'aol.co.uk', 'aol.de', 'aol.fr', 'aim.com', 'verizon.com',
  'proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me',

  // Legacy & regional webmail
  'juno.com', 'untd.com', 'netzero.com', 'netzero.net', 'excite.com', 'lycos.com',
  'mail.com', 'email.com', 'usa.com', 'post.com', 'iname.com', 'dr.com',
  'consultant.com', 'cheerful.com', 'europe.com', 'asia.com', 'writeme.com',
  'gmx.com', 'gmx.de', 'gmx.net', 'gmx.at', 'gmx.ch', 'gmx.co.uk', 'gmx.fr', 'gmx.us',
  'web.de', 'freenet.de', 't-online.de', 'arcor.de', 'vodafone.de', 'online.de',
  'yandex.com', 'yandex.ru', 'yandex.ua', 'yandex.by', 'yandex.kz', 'ya.ru',
  'mail.ru', 'bk.ru', 'inbox.ru', 'list.ru', 'rambler.ru',
  'zoho.com', 'zohomail.com', 'zohomail.eu', 'zohomail.in',
  'fastmail.com', 'fastmail.fm', 'fastmail.us', 'fastmail.co.uk', 'fastmail.org',
  'hey.com', 'tutanota.com', 'tutamail.com', 'tuta.com', 'tuta.io', 'keemail.me',
  'hushmail.com', 'hush.com', 'hush.ai', 'mailfence.com', 'runbox.com', 'posteo.de',
  'posteo.net', 'mailbox.org', 'startmail.com', 'disroot.org', 'riseup.net',
  'rediffmail.com', 'rediff.com', 'sify.com', 'indiatimes.com',
  '163.com', '126.com', 'yeah.net', 'qq.com', 'foxmail.com', 'sina.com', 'sina.cn',
  'sohu.com', 'aliyun.com', '139.com', '189.cn',
  'naver.com', 'daum.net', 'hanmail.net', 'nate.com', 'kakao.com',
  'seznam.cz', 'email.cz', 'post.cz', 'centrum.cz', 'volny.cz', 'atlas.cz',
  'wp.pl', 'onet.pl', 'interia.pl', 'o2.pl', 'tlen.pl', 'gazeta.pl', 'poczta.fm',
  'libero.it', 'virgilio.it', 'tin.it', 'tiscali.it', 'alice.it', 'fastwebnet.it',
  'katamail.com', 'email.it', 'pec.it',
  'orange.fr', 'wanadoo.fr', 'laposte.net', 'free.fr', 'sfr.fr', 'neuf.fr',
  'bbox.fr', 'numericable.fr', 'club-internet.fr', 'aliceadsl.fr', 'voila.fr',
  'bluewin.ch', 'hispeed.ch', 'sunrise.ch', 'gmx.li',
  'btinternet.com', 'btopenworld.com', 'bt.com', 'sky.com', 'virginmedia.com',
  'ntlworld.com', 'blueyonder.co.uk', 'talktalk.net', 'tiscali.co.uk', 'plus.com',
  'bigpond.com', 'bigpond.net.au', 'optusnet.com.au', 'iinet.net.au', 'tpg.com.au',
  'ozemail.com.au', 'dodo.com.au', 'internode.on.net', 'xtra.co.nz', 'spark.co.nz',
  'rogers.com', 'bell.net', 'shaw.ca', 'telus.net', 'sympatico.ca', 'cogeco.ca',
  'videotron.ca', 'eastlink.ca', 'sasktel.net', 'mts.net', 'mymts.net',
  'uol.com.br', 'bol.com.br', 'terra.com.br', 'ig.com.br', 'globo.com', 'globomail.com',
  'r7.com', 'zipmail.com.br', 'oi.com.br',
  'abv.bg', 'mail.bg', 'freemail.hu', 'citromail.hu', 'index.hu',
  'sapo.pt', 'clix.pt', 'ziggo.nl', 'kpnmail.nl', 'xs4all.nl', 'planet.nl', 'hetnet.nl',
  'home.nl', 'chello.nl', 'upcmail.nl', 'telenet.be', 'skynet.be', 'proximus.be',
  'scarlet.be', 'telia.com', 'bredband.net', 'spray.se', 'online.no', 'frisurf.no',
  'kolumbus.fi', 'elisanet.fi', 'suomi24.fi', 'luukku.com', 'iki.fi',
  'aon.at', 'chello.at', 'utanet.at', 'inode.at', 'eircom.net', 'oceanfree.net',
  'telefonica.net', 'movistar.es', 'ono.com', 'terra.es', 'ya.com',

  // US residential ISPs & legacy dial-up/cable mail
  'comcast.net', 'xfinity.com', 'att.net', 'sbcglobal.net', 'bellsouth.net',
  'pacbell.net', 'ameritech.net', 'swbell.net', 'nvbell.net', 'prodigy.net',
  'flash.net', 'snet.net', 'wans.net', 'verizon.net', 'charter.net', 'spectrum.net',
  'twc.com', 'rr.com', 'roadrunner.com', 'brighthouse.com', 'cox.net',
  'earthlink.net', 'mindspring.com', 'ix.netcom.com', 'peoplepc.com',
  'centurylink.net', 'embarqmail.com', 'q.com', 'qwest.net', 'qwestoffice.net',
  'frontier.com', 'frontiernet.net', 'windstream.net', 'mediacombb.net',
  'suddenlink.net', 'optimum.net', 'optonline.net', 'rcn.com', 'cableone.net',
  'sparklight.net', 'hughes.net', 'consolidated.net', 'tds.net', 'gci.net',
  'hawaiiantel.net', 'wowway.com', 'knology.net', 'wideopenwest.com',
  'atlanticbb.net', 'breezeline.net', 'metrocast.net', 'ptd.net', 'epix.net',
  'zoominternet.net', 'armstrongonewire.com', 'buckeye-express.com', 'cinci.rr.com',
  'nyc.rr.com', 'tampabay.rr.com', 'austin.rr.com', 'san.rr.com', 'socal.rr.com',
  'triad.rr.com', 'nc.rr.com', 'carolina.rr.com', 'neo.rr.com', 'columbus.rr.com',
  'wi.rr.com', 'twcny.rr.com', 'rochester.rr.com', 'satx.rr.com', 'houston.rr.com',
  'kc.rr.com', 'hawaii.rr.com', 'maine.rr.com', 'cfl.rr.com', 'sc.rr.com',
  'fuse.net', 'mchsi.com', 'comporium.net', 'hargray.com', 'gvtc.com',
  'sonic.net', 'dslextreme.com', 'speakeasy.net', 'covad.net', 'netscape.net',
  'netscape.com', 'compuserve.com', 'cs.com', 'wmconnect.com', 'jps.net',

  // Privacy & email alias relays
  'duck.com', 'mozmail.com', 'privaterelay.appleid.com', 'simplelogin.com',
  'simplelogin.co', 'simplelogin.io', 'simplelogin.fr', 'slmail.me', 'aleeas.com',
  'dralias.com', 'passinbox.com', 'passmail.net', 'passmail.com', 'passfwd.com',
  'addy.io', 'anonaddy.com', 'anonaddy.me', '33mail.com', 'burnermail.io',
  'maskedemail.com', 'cloak.id', 'relay.firefox.com', 'duckduckgo.com',

  // Top disposable & temporary inbox domains
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.org', 'guerrillamail.net',
  'guerrillamail.biz', 'guerrillamail.de', 'guerrillamailblock.com', 'sharklasers.com',
  'grr.la', 'pokemail.net', 'spam4.me', 'yopmail.com', 'yopmail.fr', 'yopmail.net',
  'cool.fr.nf', 'jetable.fr.nf', '10minutemail.com', '10minutemail.net', '10minmail.com',
  'tempmail.com', 'temp-mail.org', 'temp-mail.io', 'tempail.com', 'tmpmail.org',
  'tmpmail.net', 'trashmail.com', 'trashmail.net', 'trashmail.org', 'trashmail.me',
  'maildrop.cc', 'getnada.com', 'nada.email', 'dispostable.com', 'throwawaymail.com',
  'fakeinbox.com', 'mailnesia.com', 'mintemail.com', 'mytemp.email', 'mohmal.com',
  'mailcatch.com', 'mailnull.com', 'spamgourmet.com', 'spambox.us', 'spamfree24.org',
  'discard.email', 'discardmail.com', 'getairmail.com', 'harakirimail.com',
  'incognitomail.org', 'jetable.org', 'mailtemp.net', 'meltmail.com', 'mt2015.com',
  'noopmail.com', 'nowmymail.com', 'sharklasers.com', 'spamex.com', 'spaml.com',
  'tempinbox.com', 'tempmailaddress.com', 'throwaway.email', 'wegwerfmail.de',
  'wegwerfmail.net', 'wegwerfmail.org', 'emailondeck.com', 'crazymailing.com',
  'inboxbear.com', 'mailsac.com', 'moakt.com', 'moakt.ws', 'tmail.ws', 'dropmail.me',
  'guerrillamail.info', 'example.com', 'example.org', 'example.net', 'test.com',
]

export const INSTANT_BLOCKED_EMPLOYER_DOMAIN_SET = new Set<string>(
  INSTANT_BLOCKED_EMPLOYER_DOMAINS
)

export function extractEmployerEmailDomain(raw?: string | null): string {
  const cleaned = String(raw || '').trim().toLowerCase()
  if (!cleaned) return ''
  let host = cleaned
  if (host.includes('@')) {
    const parts = host.split('@')
    if (parts.length !== 2 || !parts[0] || !parts[1]) return ''
    host = parts[1].trim()
  } else {
    host = host
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0]
      .split('?')[0]
      .split('#')[0]
      .trim()
  }
  host = host.replace(/\.+$/, '')
  if (!host || !host.includes('.') || host.startsWith('.') || /\s/.test(host)) {
    return ''
  }
  return host
}

export function isBasicEmailSyntaxValid(email?: string | null): boolean {
  const norm = String(email || '').trim().toLowerCase()
  if (!norm || norm.length > 254) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(norm)
}

export function isInternalSpecialSauceDomain(domain?: string | null): boolean {
  const d = String(domain || '').trim().toLowerCase()
  return (
    d === 'specialsauce.io' ||
    d.endsWith('.specialsauce.io') ||
    d === 'specialsauce.test' ||
    d.endsWith('.specialsauce.test')
  )
}

/**
 * Walks parent domain suffixes from most-specific to registrable root, stopping
 * above public suffixes (including multi-part suffixes like co.uk / com.au).
 * Examples:
 * - "mail.juno.com" -> ["mail.juno.com", "juno.com"]
 * - "austin.rr.com" -> ["austin.rr.com", "rr.com"]
 * - "acme.co.uk" -> ["acme.co.uk"]
 * - "hr.acme.co.uk" -> ["hr.acme.co.uk", "acme.co.uk"]
 * - "sub.bigpond.net.au" -> ["sub.bigpond.net.au", "bigpond.net.au"]
 */
export function getWalkableDomainCandidates(domain: string): string[] {
  const norm = String(domain || '').trim().toLowerCase().replace(/\.+$/, '')
  if (!norm || !norm.includes('.')) return []
  const labels = norm.split('.').filter(Boolean)
  if (labels.length < 2) return []

  const lastTwo = `${labels[labels.length - 2]}.${labels[labels.length - 1]}`
  const minLabels = MULTI_PART_PUBLIC_SUFFIXES.has(lastTwo) ? 3 : 2
  if (labels.length < minLabels) return []

  const candidates: string[] = []
  for (let i = 0; i <= labels.length - minLabels; i++) {
    candidates.push(labels.slice(i).join('.'))
  }
  return candidates
}

export function matchesBlockedDomainSet(
  domain: string,
  blockedSet: ReadonlySet<string>
): boolean {
  const candidates = getWalkableDomainCandidates(domain)
  if (candidates.length === 0) return true
  return candidates.some((candidate) => blockedSet.has(candidate))
}

export function isInstantBlockedEmployerDomain(
  emailOrDomain?: string | null,
  qaBypassList?: Array<string | { email?: string | null }> | null
): boolean {
  const norm = String(emailOrDomain || '').trim().toLowerCase()
  if (!norm) return true
  const domain = extractEmployerEmailDomain(norm)
  if (!domain) return true

  if (isInternalSpecialSauceDomain(domain)) {
    return false
  }

  if (Array.isArray(qaBypassList)) {
    const matched = qaBypassList.some((entry) => {
      const e = typeof entry === 'string' ? entry : entry?.email
      return String(e || '').trim().toLowerCase() === norm
    })
    if (matched) return false
  }

  return matchesBlockedDomainSet(domain, INSTANT_BLOCKED_EMPLOYER_DOMAIN_SET)
}
