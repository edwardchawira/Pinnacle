// Everything the admin can edit: `schema` drives the editor and validation, `defaults` is the original site.
const text = (label, max = 120, more) => ({ type: 'text', label, max, ...more })
const lines = (label, max = 600, more) => ({ type: 'lines', label, max, ...more })
const number = (label, min, max, more) => ({ type: 'number', label, min, max, step: 1, ...more })
const image = (label, more) => ({ type: 'image', label, ...more })
const color = label => ({ type: 'color', label })
const email = label => ({ type: 'email', label, max: 254 })
const id = prefix => ({ type: 'id', prefix })
const select = (label, options) => ({ type: 'select', label, options })
const group = (label, fields, hint) => ({ type: 'group', label, fields, hint })
const list = (label, item, min, max, more) => ({ type: 'list', label, item, min, max, ...more })

export const schema = group('Website', {
  header: group('Logo & menu', {
    logo: image('Logo', { transparent: true }),
    logoAlt: text('Logo description for screen readers'),
    menu: text('Phone menu button', 20),
    venue: text('Venue link', 30),
    location: text('Location link', 30),
    collaboration: text('Collaboration link', 30),
    support: text('Support link', 30),
    admin: text('Admin link', 30),
    book: text('Booking button', 40)
  }),
  hero: group('Top of the page', {
    eyebrow: text('Small heading'),
    title: lines('Main heading', 120),
    text: lines('Introduction'),
    button: text('Booking button', 40),
    scroll: text('Scroll link', 30),
    photos: list('Photos', group('Photo', {
      src: image('Photo'),
      alt: text('Photo description for screen readers', 200)
    }), 4, 4)
  }),
  venue: group('The venue', {
    eyebrow: text('Small heading'),
    title: lines('Heading', 120),
    text: lines('Text')
  }),
  services: list('Services, rooms & prices', group('Service', {
    id: id('service'),
    cardTitle: text('Name on the venue card', 40),
    cardText: text('Text on the venue card'),
    tab: text('Name on the booking tab', 30),
    name: text('Heading in the booking section', 60),
    description: lines('Description'),
    kit: list('Equipment', text('Item'), 0, 12),
    minHours: number('Shortest booking (hours)', 1, 16),
    maxHours: number('Longest booking (hours)', 1, 16),
    rooms: list('Rooms', group('Room', {
      id: id('room'),
      name: text('Room name', 60),
      description: text('Description', 200, { optional: true }),
      photo: image('Photo'),
      pricing: select('Price type', { hour: 'Per hour', package: 'Fixed price for the session' }),
      price: number('Price (£)', 0, 10000, { step: 0.01 }),
      session: text('Session details, such as "Audio only"', 80, { optional: true })
    }), 1, 12)
  }), 1, 6, { hint: 'Price changes also apply to payment emails sent or re-sent from then on.' }),
  location: group('Find us', {
    eyebrow: text('Small heading'),
    title: lines('Heading', 120),
    address: lines('Address', 300),
    text: lines('Opening hours text'),
    button: text('Directions button', 40),
    map: text('Google Maps search', 200)
  }),
  collaboration: group('Collaboration', {
    eyebrow: text('Small heading'),
    title: lines('Heading', 120),
    text: lines('Text'),
    button: text('Button', 40),
    email: email('Contact email')
  }),
  support: group('Support & FAQs', {
    eyebrow: text('Small heading'),
    title: lines('Heading', 120),
    faqs: list('Questions', group('Question', {
      question: text('Question', 200),
      answer: lines('Answer', 1500)
    }), 0, 30)
  }),
  booking: group('Booking section', {
    open: number('First start time (hour, 8 to 23)', 8, 23),
    close: number('Latest finish time (hour, 24 is midnight)', 9, 24),
    heading: text('Bar heading', 60),
    eyebrow: text('Small heading'),
    title: lines('Heading', 120),
    locationLabel: text('Location label', 40),
    location: text('Location'),
    dateLabel: text('Date label', 40),
    startLabel: text('Start time label', 40),
    finishLabel: text('Finish time label', 40),
    select: text('Room button', 30),
    unavailable: text('Room button when taken', 30),
    dialogEyebrow: text('Confirmation small heading', 60),
    nameLabel: text('Name label', 60),
    emailLabel: text('Email label', 80),
    requirementsLabel: text('Additional requirements label', 80),
    requirementsHint: text('Example text inside the requirements box', 150, { optional: true }),
    request: text('Confirm button', 40),
    sent: lines('Message when the payment email is sent', 300),
    queued: lines('Message when the payment email is delayed', 300)
  }),
  email: group('Payment email', {
    subject: text('Subject, before the payment reference', 100),
    title: text('Title', 60),
    intro: lines('Opening, after "Hi" and the customer’s name', 600),
    note: lines('Closing note', 1000),
    address: text('Address at the bottom', 300)
  }, 'Room, date, time, amount, bank details and reference are added automatically. Bank details are set in Vercel.'),
  footer: group('Footer', {
    text: text('Text', 200),
    copyright: text('Copyright')
  }),
  colors: group('Colours', {
    orange: color('Main accent, location section'),
    blue: color('Collaboration section'),
    pink: color('Second service card'),
    lime: color('Support section, third service card')
  }),
  search: group('Google & browser tab', {
    title: text('Page title', 70),
    description: lines('Description', 200)
  })
})

const room = (id, name, photo, price, session = '', description = '', pricing = 'hour') =>
  ({ id, name, description, photo: 'assets/' + photo + '.jpeg', pricing, price, session })
const episodes = '2 episodes · 3 hours'

export const defaults = {
  header: {
    logo: 'assets/pinnacle.png', logoAlt: 'Pinnacle Studios home', menu: 'MENU', venue: 'VENUE', location: 'LOCATION',
    collaboration: 'COLLABORATION', support: 'SUPPORT', admin: 'ADMIN', book: 'BOOK A STUDIO'
  },
  hero: {
    eyebrow: 'ONE VENUE. THREE WAYS TO CREATE.',
    title: 'YOUR SOUND\nSTARTS HERE.',
    text: 'Professional studios, ready when you are. Open late, built for loud ideas.',
    button: 'BOOK YOUR SESSION',
    scroll: 'EXPLORE',
    photos: [
      { src: 'assets/stage.jpeg', alt: 'Rehearsal stage with drums and a keyboard' },
      { src: 'assets/interface.jpeg', alt: 'Studio audio controls under blue lighting' },
      { src: 'assets/control.jpeg', alt: 'Recording studio with a mixing desk and two Pinnacle monitors' },
      { src: 'assets/lounge.jpeg', alt: 'Studio seating area with a sofa and armchairs' }
    ]
  },
  venue: {
    eyebrow: 'THE VENUE', title: 'SPACE TO MAKE\nIT REAL.',
    text: 'Rehearsal, recording and podcast studios under one roof. Turn up with an idea; everything else is ready.'
  },
  services: [
    {
      id: 'rehearsal', cardTitle: 'REHEARSAL', cardText: 'Turn the setlist into a live set', tab: 'Rehearsal',
      name: 'Band practice spaces',
      description: 'A private, punchy-sounding room where your group can tighten the set, test new ideas and play at the volume the music deserves.',
      kit: ['Stage-ready drum setup', 'Dedicated guitar and bass rigs', 'Vocal system with multiple microphones'],
      minHours: 2, maxHours: 4,
      rooms: [
        room('The Engine Room', 'The Engine Room', 'control', 18, '', 'Best for trios and compact bands'),
        room('The Assembly Room', 'Rehearsal', 'keyboard', 18, '', 'Extra floor space for larger line-ups')
      ]
    },
    {
      id: 'recording', cardTitle: 'RECORDING', cardText: 'Give every take room to breathe', tab: 'Recording',
      name: 'Recording suites',
      description: 'Choose audio only or audio and video. Both options have a two-hour minimum.',
      kit: ['Detailed studio condenser microphone', 'Low-latency interface and reference speakers', 'Separate acoustically treated vocal area'],
      minHours: 2, maxHours: 4,
      rooms: [
        room('The Vocal Suite', 'The Vocal Suite', 'console', 23, 'Audio only'),
        room('The Live Suite', 'The Live Suite', 'monitors', 30, 'Audio and video')
      ]
    },
    {
      id: 'podcast', cardTitle: 'PODCAST', cardText: 'Make conversation sound effortless', tab: 'Podcast',
      name: 'Conversation suites',
      description: 'Record two podcast episodes in one three-hour session. The minimum booking is two episodes.',
      kit: ['Four close-talk broadcast microphones', 'Individual monitoring for every speaker', 'Optional dual-camera recording layout'],
      minHours: 3, maxHours: 3,
      rooms: [
        room('The Roundtable', 'The Roundtable', 'lounge', 200, episodes, 'A comfortable setup for four voices', 'package'),
        room('The Broadcast Suite', 'The Broadcast Suite', 'seating', 200, episodes, 'More space for guests and video', 'package')
      ]
    }
  ],
  location: {
    eyebrow: 'FIND US', title: 'ONE HOME.\nALL YOUR IDEAS.',
    address: 'Unit 4 Robinson Industrial Estate,\nShaftesbury Street, Derby, DE23 8NL, UK',
    text: 'One dedicated Derby venue. Open daily, 8am–midnight.',
    button: 'GET DIRECTIONS ↗', map: 'Pinnacle Sound Studios Derby DE23 8NL'
  },
  collaboration: {
    eyebrow: 'COLLABORATION', title: 'BRING PEOPLE.\nBUILD SOMETHING.',
    text: 'From writing camps and album sessions to creator takeovers, our venue is set up for shared work.',
    button: 'START A CONVERSATION', email: 'info@pinnaclessa.co.uk'
  },
  support: {
    eyebrow: 'SUPPORT', title: 'NEED A HAND?',
    faqs: [
      { question: 'What should I bring?', answer: 'Your instrument, laptop or SD card—depending on the room. Core equipment is included.' },
      { question: 'Can I change my booking?', answer: 'Yes. Sessions can be moved up to 24 hours before the start time.' },
      { question: 'Is the venue staffed?', answer: 'A host is on site during opening hours and our support line is available throughout your booking.' }
    ]
  },
  booking: {
    open: 8, close: 24, heading: 'BOOK A STUDIO', eyebrow: 'CHOOSE YOUR SESSION', title: 'BOOK THE ROOM.',
    locationLabel: 'Location', location: 'Derby, Shaftesbury Street', dateLabel: 'Date', startLabel: 'Start time',
    finishLabel: 'Finish time', select: 'SELECT', unavailable: 'UNAVAILABLE', dialogEyebrow: 'YOUR SESSION',
    nameLabel: 'Full name', emailLabel: 'Email for your payment request',
    requirementsLabel: 'Additional requirements (optional)', requirementsHint: 'Equipment, setup or anything else we should know', request: 'REQUEST BOOKING',
    sent: 'Check your email for bank transfer instructions.',
    queued: 'Your payment email is pending. The studio will need to send it before you pay.'
  },
  email: {
    subject: 'Pinnacle Studios payment request',
    title: 'PAYMENT REQUEST',
    intro: 'Please pay by bank transfer to secure your studio session.',
    note: 'Use the exact payment reference so we can match your transfer. Your booking is awaiting payment and studio confirmation.',
    address: 'Pinnacle Sound Studios, Unit 4 Robinson Industrial Estate, Shaftesbury Street, Derby, DE23 8NL'
  },
  footer: { text: 'STUDIO TIME FOR PEOPLE WHO MAKE THINGS.', copyright: '© 2026 Pinnacle Studios' },
  colors: { orange: '#ff5a36', blue: '#287dff', pink: '#ff78ad', lime: '#c8ef32' },
  search: {
    title: 'Pinnacle Studios — Book your session',
    description: 'Book rehearsal, recording and podcast studios at Pinnacle Studios.'
  }
}

const imagePath = /^(?:(?:assets|uploads)\/[\w-]+\.(?:png|jpeg|webp)|https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/pinnacle-images\/[\w-]+\.(?:png|jpeg|webp))$/
export const emailPattern = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/

function clean(field, value, path) {
  const need = (ok, message) => {
    if (!ok) throw Object.assign(new Error((path || 'Website') + ': ' + message), { code: 400 })
  }
  const at = label => path ? path + ' → ' + label : label
  switch (field.type) {
    case 'group':
      need(value && typeof value === 'object', 'is missing.')
      return Object.fromEntries(Object.entries(field.fields).map(([key, child]) =>
        [key, clean(child, value[key], at(child.label ?? key))]))
    case 'list':
      need(Array.isArray(value) && value.length >= field.min && value.length <= field.max,
        field.min === field.max ? 'needs ' + field.min + ' items.' : 'needs ' + field.min + ' to ' + field.max + ' items.')
      return value.map((item, index) => clean(field.item, item, path + ' → ' + field.item.label + ' ' + (index + 1)))
    case 'number':
      need(typeof value === 'number' && value >= field.min && value <= field.max, 'enter a number from ' + field.min + ' to ' + field.max + '.')
      need(field.step === 1 ? Number.isInteger(value) : Math.abs(value * 100 - Math.round(value * 100)) < 1e-6,
        field.step === 1 ? 'enter a whole number.' : 'use pounds and pence.')
      return value
    case 'select':
      need(Object.hasOwn(field.options, value), 'choose an option.')
      return value
  }
  need(typeof value === 'string', 'is missing.')
  value = value.replaceAll('\r', '').trim()
  switch (field.type) {
    case 'image': need(imagePath.test(value), 'choose a photo.'); return value
    case 'color': need(/^#[0-9a-f]{6}$/i.test(value), 'choose a colour.'); return value
    case 'id': need(/^[\w -]{1,60}$/.test(value), 'is not valid.'); return value
  }
  need(value || field.optional, 'cannot be empty.')
  need(value.length <= field.max, 'use ' + field.max + ' characters or fewer.')
  need(field.type === 'lines' || !value.includes('\n'), 'use one line.')
  need(field.type !== 'email' || emailPattern.test(value), 'enter a valid email address.')
  return value
}

export function validate(value) {
  const content = clean(schema, value, '')
  const fail = message => { throw Object.assign(new Error(message), { code: 400 }) }
  const { open, close } = content.booking
  if (open >= close) fail('Booking section: the latest finish must be after the first start time.')
  const seen = new Set()
  const unique = (kind, value, message) => {
    const key = kind + value.toLowerCase()
    if (seen.has(key)) fail(message)
    seen.add(key)
  }
  for (const service of content.services) {
    unique('service', service.id, 'Two services share the same ID. Remove one and add it again.')
    if (service.minHours > service.maxHours) fail(service.tab + ': the shortest booking is longer than the longest.')
    if (service.minHours > close - open) fail(service.tab + ': the shortest booking does not fit your opening hours.')
    for (const room of service.rooms) {
      unique('id', room.id, 'Two rooms share the same ID. Remove one and add it again.')
      unique('name', room.name, 'Two rooms are called ' + room.name + '. Give each room its own name.')
      if (room.pricing === 'package' && !room.session) fail(room.name + ': describe what the fixed price includes.')
    }
  }
  return content
}

// Fields added to the site after a version was saved fall back to the original wording.
export const withDefaults = saved => Object.fromEntries(Object.entries(defaults).map(([key, value]) =>
  [key, Array.isArray(value) ? saved?.[key] ?? value : { ...value, ...saved?.[key] }]))

export const sessionPrice = (room, hours) => room.pricing === 'package' ? room.price : Math.round(room.price * hours * 100) / 100
export const pounds = value => '£' + (Number.isInteger(value) ? value : value.toFixed(2))
